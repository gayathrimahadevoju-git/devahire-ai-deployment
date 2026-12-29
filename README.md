# DevaHire AI — Interview Compass

**Your AI-powered interview preparation platform with a conversational interviewer and a real-time talking avatar.**

DevaHire AI is designed to help candidates practice interviews in a more interactive and engaging way. It combines conversational AI, speech technology, interview evaluation, and an interactive talking avatar.

Meet **Deva** — your AI interviewer, designed to make interview practice feel more natural and conversational.

## ✨ Key Features

### 1. AI Interview Experience
- Start interactive interview sessions.
- Receive an AI-generated interview greeting and questions.
- Continue through conversational interview turns.
- Skip questions and move to the next question.
- Experience a structured interview flow.

### 2. Deva — Talking AI Interviewer
- Interactive talking avatar powered by Talking Avatar SDK.
- Voice generation using Sarvam AI.
- Uses the Ashutosh voice configuration.
- Generated audio is delivered to Deva through the avatar server.
- Session management with automatic cleanup.

### 3. Speech and Transcription
- Real-time transcription functionality.
- Voice-based interaction during interview sessions.
- Speech generation for interview questions.
- Integration with Sarvam AI speech services.

### 4. AI Interview Evaluation
- Interview evaluation functionality.
- Performance feedback based on interview responses.
- Interview reports and performance tracking.

### 5. Application Dashboard
The application includes six main navigation sections:

- Dashboard
- My Resume
- Start Interview
- Interview History
- Performance
- Settings

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Routing | TanStack Router |
| Styling | Tailwind CSS |
| Backend and Database | Supabase |
| AI Voice Generation | Sarvam AI |
| Talking Avatar | Talking Avatar SDK |
| Server Runtime | Node.js |

## 🏗️ System Architecture

DevaHire AI uses a React frontend, Supabase backend services, and a separate Node.js avatar server.

```text
                     USER
                       |
                       v
                React Frontend
                       |
             +---------+---------+
             |                   |
             v                   v
          Supabase          Node.js Avatar
          Backend              Server
             |                   |
             v                   v
       Edge Functions      Talking Avatar SDK
             |
             v
          Sarvam AI
             |
             v
       Speech Generation
             |
             v
        Deva AI Avatar
```

### Architecture Components

- **React Frontend:** Handles the user interface and interview experience.
- **Supabase:** Provides backend services, database integration, and Edge Functions.
- **Sarvam AI:** Powers speech generation and voice-related capabilities.
- **Node.js Avatar Server:** Manages communication with the talking avatar SDK.
- **Talking Avatar SDK:** Provides Deva's interactive avatar experience.

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Git
- Supabase project
- Sarvam AI API access
- Talking Avatar API access

### 1. Clone the Repository

```bash
git clone https://github.com/gayathrimahadevoju-git/DevaHire-AI.git

cd DevaHire-AI
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root for local development.

**Frontend configuration:**

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

**Avatar server configuration:**

```env
TALKING_AVATAR_API_KEY=your_talking_avatar_api_key
```

The Node.js avatar server reads this variable when it starts.

**Supabase Edge Function configuration:**

Configure the required backend secrets in your Supabase project's Edge Function Secrets.

For Sarvam AI speech generation, configure:

```env
SARVAM_API_KEY=your_sarvam_api_key
```

Other Supabase Edge Functions may require additional backend configuration. Refer to their implementation before deployment.

**Security Guidelines:**
- Never commit `.env.local` or other environment files.
- Never expose private API keys or access tokens in frontend code.
- Store backend credentials securely in Supabase Edge Function Secrets or the appropriate server environment.
- Never publish credentials in GitHub.

### 4. Start the Frontend

Open a terminal in the project directory:

```bash
npm run dev
```

### 5. Start the Avatar Server

Open a second terminal in the project directory:

```bash
node --env-file=.env.local avatar-video-server.mjs
```

### Local Development Addresses

| Service | Address |
|---|---|
| Frontend | http://localhost:8080 |
| Avatar Server | http://localhost:8081 |

These addresses are for local development. Production deployment requires appropriate server and frontend configuration.

## 🗣️ Sarvam AI Integration

Sarvam AI is integrated into DevaHire AI for speech generation.

The application uses Sarvam's text-to-speech capabilities to generate Deva's spoken responses with the configured Ashutosh voice.

The avatar-specific speech generation is implemented through this Supabase Edge Function:

```text
supabase/functions/speak-question-avatar/
```

The function generates audio, which is then sent to the Node.js avatar server for playback through Deva.

## 📁 Project Structure

```text
DevaHire-AI/
│
├── public/
│
├── src/
│   ├── components/
│   ├── routes/
│   ├── styles.css
│   └── supabase.ts
│
├── supabase/
│   └── functions/
│       ├── evaluate-interview/
│       ├── generate-questions/
│       ├── interview-turn/
│       ├── realtime-transcription/
│       ├── speak-question/
│       └── speak-question-avatar/
│
├── avatar-video-server.mjs
├── package.json
├── package-lock.json
└── README.md
```

## 📌 Project Status

DevaHire AI is under active development.

The following capabilities have been implemented:

- Interview greeting and question flow.
- Conversational interview turns.
- Question skipping and navigation.
- Speech generation functionality.
- Real-time transcription functionality.
- Interview evaluation functionality.
- Talking avatar integration.
- Sarvam AI voice generation integration.

Production deployment, testing, and further improvements are ongoing.

## 🔐 Security

Security is an important part of the project architecture.

- API credentials are managed through environment variables and secure backend configuration.
- Private credentials must never be committed to the repository.
- Frontend code must not expose private service credentials.
- Backend integrations should use secure server-side execution.

## 🏆 Built For

**Sarvam AI Year-End Hackathon 2026**

DevaHire AI explores how conversational AI, speech technology, and interactive avatars can make interview preparation more engaging and accessible.

---

**DevaHire AI — Practice Smarter. Interview Better.**
