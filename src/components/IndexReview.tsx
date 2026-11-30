import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import {
  CheckCircle2,
  Edit2,
  Trash2,
  Plus,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Play,
  Layers,
  Sparkles,
  Clock,
  X,
  Check
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SubTopic {
  id: string;
  title: string;
  description?: string;
  videoSources: string[];
}

interface TopicNode {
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

interface UnifiedIndex {
  id: string;
  title: string;
  topics: TopicNode[];
  createdAt: string;
  updatedAt: string;
  videoCount: number;
  topicCount: number;
}

interface IndexReviewProps {
  index: UnifiedIndex;
  onApprove: (updatedIndex: UnifiedIndex) => void;
  onCancel?: () => void;
}

export function IndexReview({ index, onApprove, onCancel }: IndexReviewProps) {
  const [topics, setTopics] = useState<TopicNode[]>([...index.topics]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const startEdit = (topic: TopicNode) => {
    setEditingId(topic.id);
    setEditTitle(topic.title);
    setEditDescription(topic.description || '');
  };

  const saveEdit = (topicId: string) => {
    setTopics(topics.map(t =>
      t.id === topicId
        ? { ...t, title: editTitle, description: editDescription }
        : t
    ));
    setEditingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditTitle('');
    setEditDescription('');
  };

  const deleteTopic = (topicId: string) => {
    setTopics(topics.filter(t => t.id !== topicId));
  };

  const moveTopic = (topicId: string, direction: 'up' | 'down') => {
    const idx = topics.findIndex(t => t.id === topicId);
    if (
      (direction === 'up' && idx === 0) ||
      (direction === 'down' && idx === topics.length - 1)
    ) {
      return;
    }

    const newTopics = [...topics];
    const targetIndex = direction === 'up' ? idx - 1 : idx + 1;

    [newTopics[idx], newTopics[targetIndex]] = [newTopics[targetIndex], newTopics[idx]];

    newTopics.forEach((topic, i) => {
      topic.order = i;
    });

    setTopics(newTopics);
  };

  const addNewTopic = () => {
    const newTopic: TopicNode = {
      id: `topic-${Date.now()}`,
      title: 'New Chapter Topic',
      description: '',
      subtopics: [],
      videoSources: [],
      order: topics.length,
      timeDisplay: '00:00'
    };
    setTopics([...topics, newTopic]);
    startEdit(newTopic);
  };

  const handleApprove = () => {
    const updatedIndex: UnifiedIndex = {
      ...index,
      topics,
      topicCount: topics.length,
      updatedAt: new Date().toISOString()
    };
    onApprove(updatedIndex);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-5 pb-20 pt-2 px-2 sm:px-4">
      {/* ── Sticky Top Action Bar ────────────────────────────────────────────── */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border border-border/50 rounded-2xl p-3.5 sm:p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold text-foreground truncate">
              Review Curriculum Index
            </h2>
            <p className="text-[11px] font-mono text-muted-foreground truncate">
              {topics.length} chapters identified · Edit, reorder, or approve
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={addNewTopic}
            className="h-8 text-xs gap-1.5 rounded-lg border-border/50 hover:bg-muted/40 font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Chapter</span>
          </Button>
          <Button
            onClick={handleApprove}
            size="sm"
            className="h-8 text-xs gap-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approve & Generate</span>
          </Button>
        </div>
      </div>

      {/* ── Overview Card ───────────────────────────────────────────────────── */}
      <div className="p-4 sm:p-6 rounded-2xl border border-border/40 bg-card/40 backdrop-blur-xs space-y-2.5 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          <span>Curriculum Blueprint</span>
          <span>•</span>
          <span>{topics.length} {topics.length === 1 ? 'Chapter' : 'Chapters'}</span>
          <span>•</span>
          <span>Ready for synthesis</span>
        </div>
        <h1 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
          {index.title || 'Course Index'}
        </h1>
        <p className="text-xs text-muted-foreground leading-relaxed">
          The video transcript has been structured into {topics.length} distinct chapters. Review timestamps, reorder topics, or customize titles before comprehensive note synthesis begins.
        </p>
      </div>

      {/* ── Chapters List ───────────────────────────────────────────────────── */}
      <div className="space-y-2.5">
        {topics.map((topic, idx) => (
          <div
            key={topic.id}
            className="rounded-xl border border-border/40 bg-card/35 hover:bg-card/65 transition-all p-3.5 sm:p-4 space-y-2.5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              {/* Order Controls */}
              <div className="flex flex-col gap-0.5 mt-0.5 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => moveTopic(topic.id, 'up')}
                  disabled={idx === 0}
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  title="Move chapter up"
                >
                  <ArrowUp className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => moveTopic(topic.id, 'down')}
                  disabled={idx === topics.length - 1}
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  title="Move chapter down"
                >
                  <ArrowDown className="w-3 h-3" />
                </Button>
              </div>

              <GripVertical className="w-4 h-4 text-muted-foreground/30 mt-1.5 shrink-0 hidden sm:block" />

              {/* Main Content Area */}
              <div className="flex-1 min-w-0">
                {editingId === topic.id ? (
                  <div className="space-y-2.5 bg-background/50 p-3 rounded-lg border border-border/40">
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Chapter title"
                      className="font-medium text-xs sm:text-sm bg-background border-border/50"
                    />
                    <Textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Chapter description (optional)"
                      rows={2}
                      className="text-xs bg-background border-border/50"
                    />
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        onClick={() => saveEdit(topic.id)}
                        className="h-7 text-xs px-2.5 gap-1.5"
                      >
                        <Check className="w-3 h-3" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={cancelEdit}
                        className="h-7 text-xs px-2.5 gap-1.5"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <h3 className="text-xs sm:text-sm font-semibold text-foreground leading-snug">
                        {topic.title}
                      </h3>
                      {topic.timeDisplay && (
                        <span className="font-mono text-[11px] text-primary bg-primary/10 border border-primary/25 px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>{topic.timeDisplay}</span>
                        </span>
                      )}
                    </div>

                    {topic.description && (
                      <p className="text-xs text-muted-foreground leading-relaxed pl-0.5">
                        {topic.description}
                      </p>
                    )}

                    {topic.subtopics && topic.subtopics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 pl-0.5">
                        {topic.subtopics.slice(0, 6).map((st) => (
                          <span
                            key={st.id}
                            className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-secondary/50 text-muted-foreground border border-border/30"
                          >
                            {st.title}
                          </span>
                        ))}
                        {topic.subtopics.length > 6 && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-secondary/30 text-muted-foreground/70">
                            +{topic.subtopics.length - 6} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              {editingId !== topic.id && (
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => startEdit(topic)}
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                    title="Edit chapter title & description"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteTopic(topic.id)}
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                    title="Delete chapter"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ── Add Chapter Prompt ──────────────────────────────────────────────── */}
      <Button
        variant="outline"
        onClick={addNewTopic}
        className="w-full h-9 text-xs gap-2 border-dashed border-border/60 hover:bg-muted/30 text-muted-foreground hover:text-foreground rounded-xl"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add Another Chapter</span>
      </Button>

      {/* ── Bottom Approval Card ────────────────────────────────────────────── */}
      <div className="p-4 sm:p-5 rounded-2xl border border-border/40 bg-card/60 backdrop-blur-xs flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
        <div>
          <h4 className="text-xs sm:text-sm font-semibold text-foreground">
            Ready to generate comprehensive notes?
          </h4>
          <p className="text-[11px] text-muted-foreground">
            Synthesizes detailed technical notes, code breakdowns, and quizzes for all {topics.length} chapters.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {onCancel && (
            <Button
              onClick={onCancel}
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-initial h-8 text-xs rounded-lg"
            >
              Cancel
            </Button>
          )}
          <Button
            onClick={handleApprove}
            size="sm"
            className="flex-1 sm:flex-initial h-8 text-xs gap-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approve & Continue</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
