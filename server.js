import express from 'express';
import * as dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// --- Configuration ---
dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(API_KEY);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- Middleware ---
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- API Routes ---
app.get('/api/models', async (req, res) => {
    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`API Error: ${response.statusText}`);
        }
        const data = await response.json();
        const filteredModels = data.models.filter(m => 
            m.supportedGenerationMethods.includes('generateContent')
        );
        res.json(filteredModels);
    } catch (error) {
        console.error('Error fetching models:', error);
        res.status(500).json({ message: 'Failed to fetch models.' });
    }
});

app.post('/api/generate', async (req, res) => {
    const { topic, modelName } = req.body;
    if (!topic || !modelName) {
        return res.status(400).json({ message: 'Topic and modelName are required.' });
    }
    try {
        console.log(`Generating content for topic: "${topic}" using model: "${modelName}"`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const prompt = `Write a short, engaging technical blog post about "${topic}". The post must be in Markdown format, include a title, and contain at least one code block example.`;
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        const contentDir = path.join(__dirname, 'content');
        if (!fs.existsSync(contentDir)) fs.mkdirSync(contentDir);
        const fileName = `${topic.toLowerCase().replace(/\s/g, '-')}-${Date.now()}.md`;
        const filePath = path.join(contentDir, fileName);
        fs.writeFileSync(filePath, text);
        console.log(`Successfully generated and saved: ${filePath}`);
        res.json({ message: 'Content generated successfully!', filePath: filePath });
    } catch (error) {
        console.error('Error generating content:', error.message);
        // *** NEW: Better error handling ***
        if (error.toString().includes('429')) {
            return res.status(429).json({ message: `Rate limit exceeded. Please wait a minute and try again.` });
        }
        if (error.message.includes('503')) {
            return res.status(503).json({ message: `The model "${modelName}" is currently overloaded. Please try again.` });
        }
        res.status(500).json({ message: `An error occurred while generating content.` });
    }
});

// --- Server Start ---
app.listen(PORT, () => console.log(`Server is running at http://localhost:${PORT}`));
