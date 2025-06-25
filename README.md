# AnimEd - AI Powered Educational Videos

AnimEd is a Next.js application that uses Generative AI to create engaging, educational, anime-style video storyboards from user prompts.

## Core Technologies
- **Framework**: Next.js (App Router)
- **UI**: React, ShadCN UI, Tailwind CSS
- **AI/Backend**: Genkit (with Google AI)
- **Hosting**: Configured for Firebase App Hosting

---

## How to Set Up and Run This Project Locally

Follow these steps to download and run the AnimEd project on your local computer using an editor like VS Code.

### ✅ Step 1: Prerequisites

Before you begin, ensure you have the following installed:

1.  **Node.js**: It is recommended to use Node.js v20 or later. You can download it from [nodejs.org](https://nodejs.org/).
2.  **Firebase CLI**: The Firebase Command Line Interface is essential for interacting with Firebase services.

    Open your terminal or command prompt and run the following command to install it globally:
    ```bash
    npm install -g firebase-tools
    ```
    After installation, log in to your Google account by running:
    ```bash
    firebase login
    ```
    Follow the on-screen instructions to complete the login process.

### ✅ Step 2: Get the Project Code

Create a folder on your computer for the project and navigate into it. You should copy all the project files (like `package.json`, `next.config.ts`, the `src` folder, etc.) into this new folder.

```bash
mkdir animed-app
cd animed-app
# Now, copy all project files into this 'animed-app' folder.
```

### ✅ Step 3: Set Up Environment Variables

The AI features in this app are powered by Google's Generative AI models through Genkit. You need an API key to use them.

1.  **Get a Google AI API Key**: Visit [Google AI Studio](https://aistudio.google.com/app/apikey) to create your free API key.
2.  **Create an Environment File**: In the root of your project folder (`animed-app`), create a new file named `.env.local`.
3.  **Add the API Key**: Open `.env.local` and add the following line, pasting your API key after the `=`:
    ```
    GOOGLE_API_KEY=YOUR_API_KEY_HERE
    ```
    This file is kept private on your local machine and should not be shared publicly.

### ✅ Step 4: Install Project Dependencies

Once the files are in place and your environment variable is set, open your terminal in the project's root folder and run the following command to install all the necessary packages defined in `package.json`:

```bash
npm install
```

### ✅ Step 5: Run the Development Servers

This project has two main parts that need to run at the same time for local development: the **Next.js web application** and the **Genkit AI flows**. You will need to open **two separate terminal windows** for this.

**In your first terminal**, run the Next.js development server:
```bash
npm run dev
```
This will start the web application, typically available at `http://localhost:9002`.

**In your second terminal**, run the Genkit development server:
```bash
npm run genkit:dev
```
This starts the Genkit service that makes the AI flows available to your Next.js application.

### ✅ Step 6: Open in VS Code and Start Building!

With the development servers running, you can now open the project folder in VS Code.

```bash
code .
```
Or, open VS Code, go to `File > Open Folder...`, and select your `animed-app` folder.

You can now explore the code, make changes, and see them live in your browser at `http://localhost:9002`.

---

## Available Scripts

-   `npm run dev`: Starts the Next.js frontend development server.
-   `npm run genkit:dev`: Starts the Genkit AI flows server.
-   `npm run build`: Creates a production-ready build of the Next.js application.
-   `npm run start`: Starts the production server after building.
-   `npm run lint`: Runs the linter to check for code quality issues.
