export type ProcessingStatus = 'idle' | 'extracting' | 'indexing' | 'awaiting-approval' | 'generating' | 'assembling' | 'complete' | 'error'
  | 'extracting-transcripts' | 'analyzing-content' | 'generating-index' | 'generating-notes' | 'assembling-notebook' | 'paused-rate-limit';

export interface VideoChapter {
  title: string;
  start_seconds: number;
  end_seconds?: number;
  time_display: string;
}

export interface VideoInfo {
  id: string;
  title: string;
  duration?: string;
  thumbnail?: string;
  channel?: string;
  chapters?: VideoChapter[];
}

export interface TranscriptSegment {
  start: number;
  text: string;
}

export interface TopicIndex {
  id: string;
  title: string;
  subtopics?: string[];
  startTime?: number;
  endTime?: number;
  timeDisplay?: string;
}

export interface SubTopic {
  id: string;
  title: string;
  description?: string;
  videoSources: string[];
}

export interface TopicNode {
  id: string;
  title: string;
  description?: string;
  subtopics: SubTopic[];
  videoSources: string[];
  order: number;
  startTime?: number;
  endTime?: number;
  timeDisplay?: string;
}

export interface UnifiedIndex {
  id: string;
  title: string;
  topics: TopicNode[];
  createdAt: string;
  updatedAt: string;
  videoCount: number;
  topicCount: number;
}

export interface TopicNotes {
  topicId: string;
  topicTitle: string;
  summary: string;
  sections: NoteSection[];
  keyTakeaways: string[];
  videoSources: VideoSourceReference[];
  generatedAt: string;
  content?: string;
  title?: string;
  startTime?: number;
  endTime?: number;
  timeDisplay?: string;
  originalContent?: string;
  enhancedAt?: string;
  enhancedWith?: string;
  isEnhanced?: boolean;
}

export interface VideoSourceReference {
  videoId: string;
  videoTitle: string;
  timestamps?: number[];
}

import type { ExtractedTranscript } from '@/services/tauri';

export interface CodeSnippet {
  language: string;
  code: string;
  filename?: string;
}

export interface MermaidDiagram {
  type: 'flowchart' | 'sequence' | 'class' | 'er' | 'gantt' | 'pie' | 'mindmap';
  code: string;
  caption?: string;
}

export interface SpecialNote {
  type: 'tip' | 'warning' | 'info' | 'important' | 'caution';
  content: string;
}

export interface NoteSection {
  id: string;
  type: 'paragraph' | 'bullets' | 'numbered' | 'code' | 'mermaid' | 'quote' | 'special' | 'heading';
  content: string;
  level?: number;
  items?: string[];
  codeSnippet?: CodeSnippet;
  diagram?: MermaidDiagram;
  specialNote?: SpecialNote;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  topics: TopicNotes[];
}

export interface NotebookMetadata {
  totalVideos: number;
  totalTopics: number;
  totalWords: number;
  estimatedReadTime: number;
  sourcePlaylistId?: string;
  sourceVideos: VideoInfo[];
}

export interface MindMapData {
  topicId: string;
  nodes: any[];
  edges: any[];
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'short';
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface InterviewQuestion {
  id: string;
  category: 'conceptual' | 'technical' | 'practical';
  question: string;
  answer: string;
  followUp?: string;
  difficulty: 'junior' | 'mid' | 'senior';
  topic: string;
}

export interface Notebook {
  id: string;
  title: string;
  description: string;
  chapters: Chapter[];
  index: UnifiedIndex;
  metadata: NotebookMetadata;
  mindMaps?: Record<string, MindMapData>;
  quiz?: QuizQuestion[];
  interviewQA?: InterviewQuestion[];
  transcripts?: ExtractedTranscript[];
  isFavorite?: boolean;
  tags?: string[];
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VideoNotes {
  videoId: string;
  notebookId?: string;
  title: string;
  index: TopicIndex[];
  notes: TopicNotes[];
  fullContent: string;
  transcripts?: ExtractedTranscript[];
  mindMaps?: Record<string, MindMapData>;
  quiz?: QuizQuestion[];
  interviewQA?: InterviewQuestion[];
  isFavorite?: boolean;
  isArchived?: boolean;
  tags?: string[];
}

export interface ProcessingStep {
  id: string;
  label: string;
  description: string;
  status: 'pending' | 'active' | 'complete' | 'error';
  progress?: number;
  details?: string;
  metadata?: {
    currentItem?: number;
    totalItems?: number;
    itemName?: string;
    subProgress?: string;
  };
}

export interface ProcessingState {
  status: ProcessingStatus;
  currentStep: number;
  steps: ProcessingStep[];
  videoInfo?: VideoInfo;
  index?: UnifiedIndex;  // For approval workflow
  topicIndex?: TopicIndex[];
  notes?: VideoNotes;
  error?: string;
  videoCount?: number;  // Total videos in playlist
  processedVideos?: number;  // Videos processed so far
}

export interface JobStatus {
  id: string;
  jobId?: string;
  notebookId?: string;
  url?: string;
  status: string;
  type: 'video' | 'playlist';
  currentStep: number;
  steps: ProcessingStep[];
  videoInfo?: VideoInfo;
  videos?: VideoInfo[];
  index?: UnifiedIndex;
  error?: string;
  notebook?: Notebook;
  createdAt: string;
  updatedAt: string;
  isLive?: boolean;
  isFavorite?: boolean;
  tags?: string[];
  isArchived?: boolean;
}
