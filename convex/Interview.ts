import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const saveInterviewQuestions = mutation({
    args: {
        questions: v.any(),
        userEmail: v.string(),
        resumeUrl: v.string(),
        jobTitle: v.optional(v.string()),
        jobDescription: v.optional(v.string())
    },
    handler: async (ctx, args) => {
        // Look up user by email since frontend userDetail might not be synced yet
        const users = await ctx.db.query('UserTable').filter(q => q.eq(q.field('email'), args.userEmail)).collect();
        let userId;

        if (users.length === 0) {
            // Create user just in case
            userId = await ctx.db.insert('UserTable', {
                email: args.userEmail,
                name: "New User",
                imageUrl: ""
            });
        } else {
            userId = users[0]._id;
        }

        const result = await ctx.db.insert('InterviewSessionTable', {
            interviewQuestions: args.questions,
            resumeUrl: args.resumeUrl,
            userId: userId,
            status: 'draft',
            jobTitle: args.jobTitle,
            jobDescription: args.jobDescription
        });
        return result;
    }
});

export const getInterviewQuestions = query({
    args: {
        interviewRecordId: v.id('InterviewSessionTable')
    },
    handler: async (ctx, args) => {
        const result = await ctx.db.get(args.interviewRecordId);
        return result;
    }
});

export const getUserInterviewAnswers = query({
    args: {
        interviewId: v.id('InterviewSessionTable')
    },
    handler: async (ctx, args) => {
        const result = await ctx.db.query('UserAnswerTable')
            .filter((q) => q.eq(q.field('interviewId'), args.interviewId))
            .collect();
        return result;
    }
});

export const saveUserAnswer = mutation({
    args: {
        interviewId: v.id('InterviewSessionTable'),
        question: v.string(),
        userAnswer: v.string(),
        createdAt: v.optional(v.string()),
        rating: v.optional(v.string()),
        feedback: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        // Check if an answer for this exact question in this interview already exists
        const existingAnswer = await ctx.db.query('UserAnswerTable')
            .filter((q) => q.and(
                q.eq(q.field('interviewId'), args.interviewId),
                q.eq(q.field('question'), args.question)
            ))
            .first();

        if (existingAnswer) {
            // Update the existing answer instead of creating a duplicate
            return await ctx.db.patch(existingAnswer._id, {
                userAnswer: args.userAnswer,
                createdAt: args.createdAt,
            });
        }

        // Otherwise insert a new one
        const result = await ctx.db.insert('UserAnswerTable', {
            interviewId: args.interviewId,
            question: args.question,
            userAnswer: args.userAnswer,
            createdAt: args.createdAt,
            rating: args.rating,
            feedback: args.feedback
        });
        return result;
    }
});

export const updateUserAnswerFeedback = mutation({
    args: {
        userAnswerId: v.id('UserAnswerTable'),
        feedback: v.string(),
        rating: v.number(),
        correctAnswer: v.string()
    },
    handler: async (ctx, args) => {
        const result = await ctx.db.patch(args.userAnswerId, {
            feedback: args.feedback,
            rating: args.rating.toString(),
            correctAnswer: args.correctAnswer
        });
        return result;
    }
});

export const getUserInterviews = query({
    args: {
        userId: v.id('UserTable')
    },
    handler: async (ctx, args) => {
        const interviews = await ctx.db.query('InterviewSessionTable')
            .filter((q) => q.eq(q.field('userId'), args.userId))
            .order('desc')
            .collect();
        return interviews;
    }
});
