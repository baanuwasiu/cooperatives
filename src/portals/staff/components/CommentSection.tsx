// src/components/staff/CommentSection.tsx
import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Trash2, MessageCircle, Send } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/shared/hooks/use-toast";
import ConfirmActionDialog from "./ConfirmActionDialog";

export type Comment = {
  id: number;
  username: string;
  date: string;
  comment: string;
  userId: string;
};

interface CommentSectionProps {
  memberId: string;
  memberName: string;
  comments: Comment[];
  onAddComment: (comment: string) => void;
  onRemoveComment: (commentId: number) => void;
  currentUserId: string;
}

export default function CommentSection({
  memberId,
  memberName,
  comments,
  onAddComment,
  onRemoveComment,
  currentUserId,
}: CommentSectionProps) {
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [deleteCommentId, setDeleteCommentId] = useState<number | null>(null);

  // Auto-scroll to bottom when new comments are added
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector(
        "[data-radix-scroll-area-viewport]"
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [comments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) {
      toast({
        title: "Comment required",
        description: "Please enter a comment before submitting.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      onAddComment(newComment.trim());
      setNewComment("");
      toast({
        title: "Comment added",
        description: "Your comment has been added successfully.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add comment. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveComment = () => {
    if (deleteCommentId === null) return;
    onRemoveComment(deleteCommentId);
    toast({
      title: "Comment removed",
      description: "Your comment has been removed successfully.",
    });
    setDeleteCommentId(null);
  };

  return (
    <Card className="h-full flex flex-col shadow-lg border-0 bg-gradient-to-b from-white to-gray-50/50">
      <CardHeader className="pb-3 border-b bg-white/80 backdrop-blur-sm">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-gray-800">
          <div className="p-1.5 rounded-full bg-blue-100">
            <MessageCircle size={16} className="text-blue-600" />
          </div>
          <div className="flex flex-col">
            <span>Comments</span>
            <span className="text-xs font-normal text-gray-500">
              {memberName} ({memberId})
            </span>
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col p-0 min-h-0">
        {/* Comments List with Auto-scroll */}
        <div className="flex-1 min-h-0">
          <ScrollArea ref={scrollAreaRef} className="h-full px-4">
            <div className="py-4 space-y-3">
              {comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="p-4 rounded-full bg-gray-100 mb-3">
                    <MessageCircle size={24} className="text-gray-400" />
                  </div>
                  <p className="text-sm text-gray-500 mb-1">No comments yet</p>
                  <p className="text-xs text-gray-400">
                    Be the first to add a comment
                  </p>
                </div>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="group relative bg-white rounded-xl p-4 shadow-sm border border-gray-100 hover:shadow-md transition-all duration-200 hover:border-gray-200"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm text-gray-900">
                              {comment.username}
                            </span>
                            {comment.userId === currentUserId && (
                              <span className="px-2 py-0.5 text-xs bg-green-100 text-green-700 rounded-full">
                                You
                              </span>
                            )}
                          </div>
                          {comment.userId === currentUserId && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteCommentId(comment.id)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 h-6 w-6 text-red-500 hover:text-red-700 hover:bg-red-50"
                              title="Remove your comment"
                            >
                              <Trash2 size={12} />
                            </Button>
                          )}
                        </div>

                        <p className="text-sm text-gray-700 leading-relaxed mb-2">
                          {comment.comment}
                        </p>

                        <span className="text-xs text-gray-400">
                          {format(
                            new Date(comment.date),
                            "MMM d, yyyy 'at' h:mm a"
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Add Comment Form - Fixed at bottom */}
        <div className="border-t bg-white/90 backdrop-blur-sm p-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a comment about this member's account..."
                className="min-h-[70px] resize-none pr-12 border-gray-200 focus:border-green-300 focus:ring-green-200 bg-white/80 text-sm" // Adjusted focus color
                maxLength={500}
              />
              <div className="absolute bottom-2 right-2 text-xs text-gray-400">
                {newComment.length}/500
              </div>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || !newComment.trim()}
              className="w-full bg-green-800 hover:bg-green-900 text-white border-0 shadow-sm h-9 text-sm font-medium" // Changed to dark green
            >
              {isSubmitting ? (
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                  Adding...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Send size={14} />
                  Add Comment
                </div>
              )}
            </Button>
          </form>
        </div>
      </CardContent>

      <ConfirmActionDialog
        open={deleteCommentId !== null}
        onOpenChange={(open) => { if (!open) setDeleteCommentId(null); }}
        title="Remove Comment"
        description="Are you sure you want to remove this comment? This action cannot be undone."
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleRemoveComment}
      />
    </Card>
  );
}
