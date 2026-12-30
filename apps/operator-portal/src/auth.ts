import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "@/lib/db";

// Operator sign-in: an emailed link, or Google when it is configured.
// Kiosks never sign in here; they hold a device cookie from pairing.
const providers: Provider[] = [];

if (process.env.EMAIL_SERVER && process.env.EMAIL_FROM) {
    providers.push(Nodemailer({ server: process.env.EMAIL_SERVER, from: process.env.EMAIL_FROM }));
} else if (process.env.NODE_ENV !== "production") {
    // Local development without a mail server: the sign-in link goes to the
    // server log instead of an inbox. Never in production.
    providers.push({
        id: "nodemailer",
        type: "email",
        name: "Email",
        from: "dev@localhost",
        maxAge: 15 * 60,
        options: {},
        async sendVerificationRequest({ identifier, url }) {
            console.log(`[dev sign-in link] ${identifier}: ${url}`);
        },
    } as Provider);
}

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) providers.push(Google);

export const { handlers, auth, signIn, signOut } = NextAuth({
    adapter: PrismaAdapter(db),
    session: { strategy: "database", maxAge: 7 * 24 * 60 * 60 },
    providers,
    pages: { signIn: "/login", verifyRequest: "/login?sent=1" },
});
