import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/login";

export const { GET, POST } = toNextJsHandler(auth);
