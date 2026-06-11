import { NextRequest, NextResponse } from "next/server";
import { api } from "@/convex/_generated/api";

export async function POST(req: NextRequest) {
    const body = await req.json();
    const { userAnswers, interviewId } = body;

    try {
        // Prepare payload for n8n
        // We expect userAnswers to be an array of objects from the DB or client that has { question, userAnswer }
        // Format the answers into a single readable string to prevent n8n expression errors
        const formattedAnswers = userAnswers.map((item: any, index: number) => {
            return `Question ${index + 1}: ${item.question}\nUser's Answer: ${item.userAnswer}\n`;
        }).join('\n');

        const payload = {
            interviewId: interviewId,
            formattedAnswers: formattedAnswers
        };

        console.log("Payload to n8n:", JSON.stringify(payload, null, 2));

        // Call n8n
        // This URL should be set in environment variables
        const n8nUrl = `${process.env.N8N_WEBHOOK_URL}/webhook/get-interview-questions-feedback`;
        // Note: User mentioned 'webhook/get-interview-questions-feedback' or similar in testing? 
        // Actually user said: "My webhook expects..." and "gives output...". 
        // User didn't specify URL, but previously used 'https://n8n-xc2y.onrender.com/webhook/get-interview-questions'.
        // I'll assume they might change the slug. Ideally this is env var.

        const response = await fetch(n8nUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error("Failed to fetch feedback from n8n");
        }

        const responseText = await response.text();
        console.log("N8N Raw Response:", responseText);

        if (!responseText || responseText.trim() === "") {
            throw new Error("n8n returned an empty response. Make sure your Feedback workflow Webhook node is set to 'Using Respond to Webhook Node' and the workflow is successfully executing.");
        }

        let parsedFeedback = [];
        try {
            const match = responseText.match(/\[[\s\S]*\]/);
            if (match) {
                parsedFeedback = JSON.parse(match[0]);
            } else {
                const data = JSON.parse(responseText);
                parsedFeedback = data?.data || data?.output || data;
            }
        } catch (e) {
            console.error("Failed to parse n8n response:", responseText);
            throw new Error("Invalid format returned from AI.");
        }

        return NextResponse.json(parsedFeedback);

    } catch (error: any) {
        console.error("Error generating feedback:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
