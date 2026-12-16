import { getEdgeFunctionErrorMessage, supabase } from './supabase';

export interface ExtractedFlashcard {
  front: string;
  back: string;
  tags: string[];
}

export interface YouTubeExtractionResult {
  videoId: string;
  videoUrl: string;
  videoTitle: string;
  authorName: string;
  hasTranscript: boolean;
  provider?: string;
  topic: string;
  importantPoints: string[];
  flashcards: ExtractedFlashcard[];
  suggestedSkill: string;
}

export async function extractYouTubeToLearningLab(params: {
  url: string;
  taskTitle?: string;
  category?: string;
}): Promise<YouTubeExtractionResult> {
  const { data, error } = await supabase.functions.invoke('coach', {
    body: {
      action: 'extract_youtube',
      url: params.url,
      taskTitle: params.taskTitle ?? '',
      category: params.category ?? '',
    },
  });

  if (error) {
    throw new Error(await getEdgeFunctionErrorMessage(error, 'YouTube extraction failed.'));
  }

  if (!data || typeof data !== 'object' || !Array.isArray((data as YouTubeExtractionResult).importantPoints)) {
    throw new Error(
      'Redeploy the coach Edge Function (supabase/functions/coach) to enable AI YouTube extraction.',
    );
  }

  return data as YouTubeExtractionResult;
}
