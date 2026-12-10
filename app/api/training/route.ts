import { getUserFromRequest } from "@/lib/supabase-auth";
import { completeTrainingForUser, getTrainingForUser, saveTrainingFeedback } from "@/lib/training-server";
import { createTrainingGet, createTrainingPost, createTrainingPut } from "@/lib/training-route-handlers";

export const GET = createTrainingGet({ getUser: getUserFromRequest, getTraining: getTrainingForUser });
export const POST = createTrainingPost({ getUser: getUserFromRequest, completeTraining: completeTrainingForUser });
export const PUT = createTrainingPut({ getUser: getUserFromRequest, saveFeedback: saveTrainingFeedback });
