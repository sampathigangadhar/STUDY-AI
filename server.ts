import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini AI client using required server-side telemetry header
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(res: Response, error: unknown, context: string): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[StudyAI Server Error - ${context}]:`, message);

  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('not configured')) {
    res.status(401).json({
      error: 'Gemini API key is missing or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'AI service rate limit reached. Please wait a moment and try again.',
    });
    return;
  }
  res.status(500).json({
    error: `Failed to ${context}: ${message}`,
  });
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function clipTextForPrompt(text: string, maxChars = 48000): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n\n[Truncated for processing — ${text.length - maxChars} additional characters omitted]`;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB max upload
  },
});

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'StudyAI' });
  });

  // 1. Extract text from uploaded PDF, DOCX, TXT, or pasted text
  app.post('/api/extract', upload.single('file'), async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file provided for extraction.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      let extractedText = '';
      let sourceType: 'pdf' | 'docx' | 'txt' = 'txt';

      if (ext === '.txt' || ext === '.md' || file.mimetype === 'text/plain') {
        sourceType = 'txt';
        extractedText = file.buffer.toString('utf-8');
      } else if (
        ext === '.docx' ||
        file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        sourceType = 'docx';
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        extractedText = result.value || '';
      } else if (ext === '.pdf' || file.mimetype === 'application/pdf') {
        sourceType = 'pdf';
        try {
          const parser = new PDFParse({ data: new Uint8Array(file.buffer) });
          const textResult = await parser.getText();
          extractedText = textResult.text || '';
          await parser.destroy();
        } catch (pdfErr) {
          console.warn('pdf-parse fallback to Gemini multimodal extraction:', pdfErr);
        }

        // If scanned PDF or minimal text extracted, use Gemini document understanding
        if (cleanExtractedText(extractedText).length < 40) {
          const ai = getAiClient();
          const interaction = await ai.interactions.create({
            model: 'gemini-4-hydrogen',
            input: [
              {
                type: 'document',
                mime_type: 'application/pdf',
                data: file.buffer.toString('base64'),
              },
              {
                type: 'text',
                text: 'Extract all readable educational text, headings, definitions, and bullet points from this PDF document verbatim. Preserve logical structure cleanly without adding commentary.',
              },
            ],
            store: false,
          });
          extractedText = interaction.output_text || '';
        }
      } else {
        res.status(400).json({
          error: 'Unsupported file format. Please upload a PDF, DOCX, or TXT file.',
        });
        return;
      }

      const cleaned = cleanExtractedText(extractedText);
      if (cleaned.length < 20) {
        res.status(422).json({
          error: 'Could not extract sufficient readable text from this file (minimum 20 characters required).',
        });
        return;
      }

      const truncated = cleaned.slice(0, 120000);
      res.json({
        fileName: file.originalname.slice(0, 180),
        sourceType,
        content: truncated,
        wordCount: countWords(truncated),
      });
    } catch (error) {
      handleAiError(res, error, 'extract document text');
    }
  });

  // 2. AI-Powered Structured Summary Generator
  app.post('/api/ai/summarize', async (req: Request, res: Response) => {
    try {
      const { title, subject, content } = req.body as {
        title?: string;
        subject?: string;
        content?: string;
      };

      if (!content || content.trim().length < 20) {
        res.status(400).json({ error: 'Study material content is too short to summarize.' });
        return;
      }

      const ai = getAiClient();
      const promptText = `Analyze the following study material and produce structured academic revision notes.

Material Title: ${title || 'Untitled Study Material'}
Subject: ${subject || 'General Studies'}

Study Material:
${clipTextForPrompt(content)}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an expert academic tutor creating high-clarity, exam-ready revision notes. Be thorough, accurate to the source material, and concise.',
        input: promptText,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              topicOverview: {
                type: 'string',
                description: 'A clear 2-3 paragraph synthesis of the entire material and its overarching theme.',
              },
              keyConcepts: {
                type: 'array',
                items: { type: 'string' },
                description: '6 to 10 essential concepts explained clearly in 1-2 sentences each.',
              },
              definitions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    term: { type: 'string' },
                    definition: { type: 'string' },
                  },
                  required: ['term', 'definition'],
                },
                description: '5 to 12 important technical or domain terms with precise definitions.',
              },
              corePrinciples: {
                type: 'array',
                items: { type: 'string' },
                description: '4 to 8 fundamental laws, mechanisms, frameworks, or relationships from the text.',
              },
              quickRevisionPoints: {
                type: 'array',
                items: { type: 'string' },
                description: '6 to 10 crisp, exam-focused memory bullets for rapid last-minute review.',
              },
            },
            required: ['topicOverview', 'keyConcepts', 'definitions', 'corePrinciples', 'quickRevisionPoints'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleAiError(res, error, 'generate study summary');
    }
  });

  // 3. AI Flashcard Generator
  app.post('/api/ai/flashcards', async (req: Request, res: Response) => {
    try {
      const { title, subject, content, count = 10 } = req.body as {
        title?: string;
        subject?: string;
        content?: string;
        count?: number;
      };

      if (!content || content.trim().length < 20) {
        res.status(400).json({ error: 'Study material content is too short to generate flashcards.' });
        return;
      }

      const safeCount = Math.min(Math.max(Number(count) || 10, 4), 20);
      const ai = getAiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an academic flashcard designer. Create active-recall flashcards with clear front questions, direct and memorable back answers, concise topic labels, and realistic difficulty ratings (Easy, Medium, Hard).',
        input: `Generate exactly ${safeCount} flashcards from this study material.

Title: ${title || 'Study Material'}
Subject: ${subject || 'General'}

Material:
${clipTextForPrompt(content)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              flashcards: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    answer: { type: 'string' },
                    topic: { type: 'string' },
                    difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
                  },
                  required: ['question', 'answer', 'topic', 'difficulty'],
                },
              },
            },
            required: ['flashcards'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"flashcards":[]}');
      res.json(parsed);
    } catch (error) {
      handleAiError(res, error, 'generate flashcards');
    }
  });

  // 4. AI Quiz Generator (MCQ, True/False, Short Answer, Mixed)
  app.post('/api/ai/quiz/generate', async (req: Request, res: Response) => {
    try {
      const { title, subject, content, format = 'MCQ', questionCount = 5 } = req.body as {
        title?: string;
        subject?: string;
        content?: string;
        format?: 'MCQ' | 'True/False' | 'Short Answer' | 'Mixed';
        questionCount?: number;
      };

      if (!content || content.trim().length < 20) {
        res.status(400).json({ error: 'Study material content is too short to generate a quiz.' });
        return;
      }

      const safeCount = Math.min(Math.max(Number(questionCount) || 5, 3), 20);
      const ai = getAiClient();

      const formatInstruction =
        format === 'MCQ'
          ? 'Every question must have type "MCQ" and exactly 4 distinct answer choices in options.'
          : format === 'True/False'
          ? 'Every question must have type "True/False", options ["True", "False"], and correctAnswer either "True" or "False".'
          : format === 'Short Answer'
          ? 'Every question must have type "Short Answer", an empty options array [], and a concise model correctAnswer (1-2 sentences).'
          : 'Mix MCQ (4 options), True/False (options ["True", "False"]), and Short Answer (options []) across the questions.';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are an exam assessment author. Create fair, unambiguous, conceptual and applied questions directly grounded in the provided study material. ${formatInstruction}`,
        input: `Create a ${safeCount}-question ${format} assessment for:
Title: ${title || 'Study Material'}
Subject: ${subject || 'General'}

Study Material:
${clipTextForPrompt(content)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: { type: 'string', enum: ['MCQ', 'True/False', 'Short Answer'] },
                    topic: { type: 'string' },
                    prompt: { type: 'string' },
                    options: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    correctAnswer: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['id', 'type', 'topic', 'prompt', 'options', 'correctAnswer', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"questions":[]}');
      res.json(parsed);
    } catch (error) {
      handleAiError(res, error, 'generate quiz');
    }
  });

  // 5. Automated Quiz Answer Evaluator & Weak Topic Detector
  app.post('/api/ai/quiz/evaluate', async (req: Request, res: Response) => {
    try {
      const { questions, answers } = req.body as {
        questions: Array<{
          id: string;
          type: 'MCQ' | 'True/False' | 'Short Answer';
          topic: string;
          prompt: string;
          options: string[];
          correctAnswer: string;
          explanation: string;
        }>;
        answers: Record<string, string>;
      };

      if (!Array.isArray(questions) || questions.length === 0) {
        res.status(400).json({ error: 'No quiz questions supplied for evaluation.' });
        return;
      }

      const shortAnswerItems = questions.filter((q) => q.type === 'Short Answer');
      const shortAnswerGrades = new Map<string, { isCorrect: boolean; feedback: string }>();

      if (shortAnswerItems.length > 0) {
        const ai = getAiClient();
        const gradingPrompt = shortAnswerItems.map((q) => ({
          id: q.id,
          question: q.prompt,
          expectedAnswer: q.correctAnswer,
          studentAnswer: answers[q.id] || '',
        }));

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction:
            'You are a fair academic grader evaluating student short-answer responses against reference answers. Mark isCorrect true if the student captures the core factual meaning accurately, even with different wording. Provide brief constructive feedback.',
          input: `Evaluate these short-answer submissions:\n${JSON.stringify(gradingPrompt, null, 2)}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                grades: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      isCorrect: { type: 'boolean' },
                      feedback: { type: 'string' },
                    },
                    required: ['id', 'isCorrect', 'feedback'],
                  },
                },
              },
              required: ['grades'],
            },
          },
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{"grades":[]}') as {
          grades: Array<{ id: string; isCorrect: boolean; feedback: string }>;
        };
        for (const g of parsed.grades || []) {
          shortAnswerGrades.set(g.id, { isCorrect: Boolean(g.isCorrect), feedback: g.feedback });
        }
      }

      let correctCount = 0;
      const weakTopicSet = new Set<string>();

      const evaluatedQuestions = questions.map((q) => {
        const userAnswer = (answers[q.id] || '').trim();
        let isCorrect = false;
        let feedback = q.explanation;

        if (q.type === 'Short Answer') {
          const graded = shortAnswerGrades.get(q.id);
          if (graded) {
            isCorrect = graded.isCorrect;
            feedback = graded.feedback ? `${graded.feedback} ${q.explanation}` : q.explanation;
          } else {
            isCorrect =
              userAnswer.length > 0 &&
              userAnswer.toLowerCase() === q.correctAnswer.trim().toLowerCase();
          }
        } else {
          isCorrect = userAnswer.toLowerCase() === q.correctAnswer.trim().toLowerCase();
        }

        if (isCorrect) {
          correctCount += 1;
        } else if (q.topic) {
          weakTopicSet.add(q.topic.trim());
        }

        return {
          ...q,
          userAnswer: userAnswer || '(No answer submitted)',
          isCorrect,
          feedback,
        };
      });

      const score = Math.round((correctCount / questions.length) * 100);
      const weakTopics = Array.from(weakTopicSet).slice(0, 20);

      res.json({
        correctCount,
        questionCount: questions.length,
        score,
        weakTopics,
        questions: evaluatedQuestions,
      });
    } catch (error) {
      handleAiError(res, error, 'evaluate quiz submission');
    }
  });

  // 6. Adaptive 7-Day Study Schedule Generator
  app.post('/api/ai/schedule', async (req: Request, res: Response) => {
    try {
      const { materials, weakTopics, examDate, title } = req.body as {
        materials: Array<{ title: string; subject: string; excerpt: string }>;
        weakTopics: string[];
        examDate?: string;
        title?: string;
      };

      if (!Array.isArray(materials) || materials.length === 0) {
        res.status(400).json({ error: 'Select or upload at least one study material to build a study schedule.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an academic study coach building an actionable, realistic 7-day adaptive study schedule. Prioritize weak topics early with active recall and spaced repetition, and conclude with timed mock review before the exam date.',
        input: `Create a personalized 7-day study schedule.

Plan Title: ${title || '7-Day Adaptive Exam Sprint'}
Target Exam Date: ${examDate || 'Not specified (use 7-day progressive mastery pacing)'}
Identified Weak Topics (prioritize these heavily): ${weakTopics?.length ? weakTopics.join(', ') : 'None recorded yet — balance across all core concepts'}

Available Study Materials:
${materials
  .slice(0, 6)
  .map((m, idx) => `${idx + 1}. ${m.title} (${m.subject})\nExcerpt: ${m.excerpt.slice(0, 1200)}`)
  .join('\n\n')}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              planTitle: { type: 'string' },
              days: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    dayNumber: { type: 'integer' },
                    dayLabel: { type: 'string' },
                    focusTopic: { type: 'string' },
                    priority: { type: 'string', enum: ['High', 'Medium', 'Review'] },
                    durationMinutes: { type: 'integer' },
                    tasks: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          description: { type: 'string' },
                          completed: { type: 'boolean' },
                        },
                        required: ['id', 'description', 'completed'],
                      },
                    },
                  },
                  required: ['dayNumber', 'dayLabel', 'focusTopic', 'priority', 'durationMinutes', 'tasks'],
                },
              },
            },
            required: ['planTitle', 'days'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"planTitle":"7-Day Study Plan","days":[]}');
      res.json(parsed);
    } catch (error) {
      handleAiError(res, error, 'generate adaptive study schedule');
    }
  });

  // Vite dev middleware or static production assets
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyAI server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start StudyAI server:', err);
  process.exit(1);
});
