import { NextRequest, NextResponse } from "next/server";
import ImageKit from "imagekit";
import aj from "@/utils/arcjet";
import { auth, currentUser } from "@clerk/nextjs/server";

var imagekit = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY as string,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY as string,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT as string,
});

export async function POST(req: NextRequest) {
    console.log(`🚨 API HIT at: ${new Date().toISOString()}`);

    try {
        const contentType = req.headers.get("content-type") || "";
        const user = await currentUser();
        const { has } = await auth();
        let file: File | null = null;
        let jobTitle = "";
        let jobDescription = "";
        const decision = await aj.protect(req); // Check rate limit
        console.log("Arcjet decision", decision);
        const isSubscribedPro = has({ plan: 'pro' });
        const isSubscribedCoaching = has({ plan: 'coaching' });

        if (decision.isDenied() && !isSubscribedPro && !isSubscribedCoaching) {
            // if (decision.reason.isRateLimit()) {
            //     return NextResponse.json({ error: "Rate limit exceeded. You can only generate 2 interviews per day on the free plan." }, { status: 429 });
            // }
            // if (decision.reason.isBot()) {
            //     return NextResponse.json({ error: "Bot detected." }, { status: 403 });
            // }
            // return NextResponse.json({ error: "Access Denied" }, { status: 403 });
        }

        // 1. Determine how to parse the request (JSON vs FormData)
        if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            file = formData.get('file') as File | null;
            jobTitle = formData.get('jobTitle') as string || "";
            jobDescription = formData.get('jobDescription') as string || "";
        } else {
            // Assume JSON if it's not form-data
            const body = await req.json();
            jobTitle = body.jobTitle;
            jobDescription = body.jobDescription;
        }

        // 2. Scenario A: File is provided (Upload -> n8n)
        if (file) {
            const bytes = await file.arrayBuffer();
            const buffer = Buffer.from(bytes);

            // Upload to ImageKit
            const uploadPdf = await imagekit.upload({
                file: buffer,
                fileName: Date.now().toString() + ".pdf",
                isPublished: true
            });

            console.log("Sending to n8n with URL:", uploadPdf.url);

            // Extract PDF Text
            let resumeText = "";
            try {
                const pdf = require('pdf-parse');
                const pdfData = await pdf(buffer);
                resumeText = pdfData.text;
                console.log("Extracted PDF text length:", resumeText.length);
            } catch (e) {
                console.error("Failed to parse PDF text", e);
            }

            // Call n8n
            const response = await fetch(`${process.env.N8N_WEBHOOK_URL}/webhook/get-interview-questions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    resumeURL: uploadPdf.url,
                    resumeText: resumeText,
                    jobTitle: jobTitle,
                    jobDescription: jobDescription
                })
            });

            if (!response.ok) {
                console.error("n8n Webhook Failed", response.status, await response.text());
                throw new Error("Failed to generate questions");
            }

            const responseText = await response.text();
            let parsedQuestions = [];
            try {
                // First attempt: try to find the innermost JSON array that looks like questions
                // by parsing the raw response as a whole first
                try {
                    const data = JSON.parse(responseText);
                    parsedQuestions = data?.output?.[0]?.content?.[0]?.text?.interview_questions || data?.data || data?.questions || data;
                } catch (e) {
                    // If raw parsing fails, fallback to regex
                    const match = responseText.match(/\[[\s\S]*\]/);
                    if (match) {
                        const extracted = JSON.parse(match[0]);
                        // If the extracted array is actually the wrapper array
                        if (extracted[0]?.content) {
                            parsedQuestions = extracted[0]?.content?.[0]?.text?.interview_questions || [];
                        } else {
                            parsedQuestions = extracted;
                        }
                    }
                }
                
                // Final safety check to ensure we have a flat array of objects with a 'question' property
                if (!Array.isArray(parsedQuestions) || parsedQuestions.length === 0 || !parsedQuestions[0].question) {
                    // Try one more deep search if it's completely malformed
                    const deepMatch = responseText.match(/\[\s*\{\s*"question"/i);
                    if (deepMatch && deepMatch.index !== undefined) {
                        const justArrayMatch = responseText.substring(deepMatch.index).match(/\[[\s\S]*?\]/);
                        if (justArrayMatch) {
                            parsedQuestions = JSON.parse(justArrayMatch[0]);
                        }
                    }
                }
            } catch (e) {
                console.error("Invalid JSON from n8n:", responseText);
                throw new Error("Invalid response format from AI service");
            }

            // Return Final Response
            return NextResponse.json({
                questions: parsedQuestions,
                resumeUrl: uploadPdf.url,
                status: 200
            });
        }

        // 3. Scenario B: No File (Direct Text -> n8n)
        else {
            console.log("Sending text-only request to n8n");

            const response = await fetch(`${process.env.N8N_WEBHOOK_URL}/webhook/get-interview-questions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    resumeURL: null,
                    jobDescription: jobDescription,
                    jobTitle: jobTitle
                })
            });

            if (!response.ok) {
                console.error("n8n Webhook Failed", response.status, await response.text());
                throw new Error("Failed to generate questions");
            }

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch (e) {
                console.error("Invalid JSON from n8n:", responseText);
                throw new Error("Invalid response format from AI service");
            }

            return NextResponse.json({
                questions: data?.output?.[0]?.content?.[0]?.text?.interview_questions || [],
                resumeUrl: null,
                status: 200
            });
        }

    } catch (error: any) {
        console.error("Server Error:", error.message);
        return NextResponse.json(
            { error: error.message || "Something went wrong" },
            { status: 500 }
        );
    }
}