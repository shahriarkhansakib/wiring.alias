'use client';

import { KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH, type KnowledgeFactDto } from '@alias/contracts';
import { BookOpen, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  createKnowledgeFact,
  deleteKnowledgeFact,
  updateKnowledgeFact,
} from '@/lib/admin-facts-api';

type KnowledgeFactsTabProps = {
  organisationId: string;
  status: 'loading' | 'error' | 'ready';
  facts: readonly KnowledgeFactDto[];
  onRetry: () => void;
  onChangeFacts: (updater: (current: KnowledgeFactDto[]) => KnowledgeFactDto[]) => void;
};

/**
 * Staff Knowledge base tab on `/admin/clients/[id]` backed by the real KnowledgeFacts API
 * (`GET`, `POST`, `PATCH`, `DELETE /api/v1/organisations/{id}/knowledge-facts`).
 */
export function KnowledgeFactsTab({
  organisationId,
  status,
  facts,
  onRetry,
  onChangeFacts,
}: KnowledgeFactsTabProps) {
  const t = useTranslations('adminClient');
  const format = useFormatter();
  const addInputId = useId();
  const addErrorId = useId();
  const editInputId = useId();
  const editErrorId = useId();

  const [newStatement, setNewStatement] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const addSubmittingRef = useRef(false);
  const editSubmittingRef = useRef(false);
  const deletingRef = useRef<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
    }
  }, [editingId]);

  if (status === 'loading') {
    return <LoadingState />;
  }

  if (status === 'error') {
    return <ErrorState message={t('knowledge.loadError')} onRetry={onRetry} />;
  }

  function validateStatement(raw: string): string | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return t('knowledge.blankError');
    }
    if (trimmed.length > KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH) {
      return t('knowledge.tooLongError');
    }
    return null;
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addSubmittingRef.current) return;

    const validation = validateStatement(newStatement);
    if (validation) {
      setAddError(validation);
      return;
    }

    const statement = newStatement.trim();
    setAddError(null);
    addSubmittingRef.current = true;
    setAdding(true);
    try {
      const created = await createKnowledgeFact(organisationId, { statement });
      onChangeFacts((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setNewStatement('');
      toast.success(t('knowledge.added'));
    } catch {
      toast.error(t('knowledge.saveError'));
    } finally {
      addSubmittingRef.current = false;
      setAdding(false);
    }
  }

  function startEdit(fact: KnowledgeFactDto) {
    setEditingId(fact.id);
    setEditingText(fact.statement);
    setEditError(null);
  }

  function cancelEdit(factId: string) {
    setEditingId(null);
    setEditingText('');
    setEditError(null);
    requestAnimationFrame(() => editButtonRefs.current[factId]?.focus());
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>, factId: string) {
    event.preventDefault();
    if (editSubmittingRef.current) return;

    const validation = validateStatement(editingText);
    if (validation) {
      setEditError(validation);
      return;
    }

    const statement = editingText.trim();
    setEditError(null);
    editSubmittingRef.current = true;
    setSavingEdit(true);
    try {
      const updated = await updateKnowledgeFact(organisationId, factId, { statement });
      onChangeFacts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setEditingId(null);
      setEditingText('');
      toast.success(t('knowledge.updated'));
    } catch {
      toast.error(t('knowledge.saveError'));
    } finally {
      editSubmittingRef.current = false;
      setSavingEdit(false);
    }
  }

  async function handleDelete(factId: string) {
    if (deletingRef.current === factId) return;
    deletingRef.current = factId;
    setDeletingId(factId);
    try {
      await deleteKnowledgeFact(organisationId, factId);
      onChangeFacts((current) => current.filter((item) => item.id !== factId));
      if (editingId === factId) {
        setEditingId(null);
        setEditingText('');
        setEditError(null);
      }
      toast.success(t('knowledge.deleted'));
    } catch {
      toast.error(t('knowledge.saveError'));
    } finally {
      if (deletingRef.current === factId) {
        deletingRef.current = null;
      }
      setDeletingId((current) => (current === factId ? null : current));
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen aria-hidden="true" className="size-4 text-muted-foreground" />
          <h2>{t('knowledge.title')}</h2>
        </CardTitle>
        <Badge variant="neutral">{t('knowledgeCount', { count: facts.length })}</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={(event) => void handleAdd(event)} className="flex flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Label htmlFor={addInputId} className="sr-only">
              {t('knowledge.addLabel')}
            </Label>
            <Input
              id={addInputId}
              value={newStatement}
              disabled={adding}
              placeholder={t('knowledge.addPlaceholder')}
              aria-invalid={addError !== null}
              aria-describedby={addError ? addErrorId : undefined}
              onChange={(event) => {
                setNewStatement(event.target.value);
                if (addError) setAddError(null);
              }}
              className="flex-1"
            />
            <Button type="submit" loading={adding} className="shrink-0">
              <Plus aria-hidden="true" />
              <span>{t('knowledge.addButton')}</span>
            </Button>
          </div>
          {addError ? (
            <p id={addErrorId} role="alert" className="text-xs text-destructive">
              {addError}
            </p>
          ) : null}
        </form>

        {facts.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={t('knowledgeEmptyTitle')}
            description={t('knowledgeEmptyDescription')}
          />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {facts.map((fact) => {
              const isEditing = editingId === fact.id;
              const isDeleting = deletingId === fact.id;
              return (
                <li
                  key={fact.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 text-sm"
                >
                  {isEditing ? (
                    <form
                      onSubmit={(event) => void handleSaveEdit(event, fact.id)}
                      className="flex flex-col gap-2"
                    >
                      <Label htmlFor={editInputId} className="sr-only">
                        {t('knowledge.editLabel')}
                      </Label>
                      <Input
                        ref={editInputRef}
                        id={editInputId}
                        value={editingText}
                        disabled={savingEdit}
                        aria-invalid={editError !== null}
                        aria-describedby={editError ? editErrorId : undefined}
                        onChange={(event) => {
                          setEditingText(event.target.value);
                          if (editError) setEditError(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            cancelEdit(fact.id);
                          }
                        }}
                      />
                      {editError ? (
                        <p id={editErrorId} role="alert" className="text-xs text-destructive">
                          {editError}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="submit" variant="secondary" size="sm" loading={savingEdit}>
                          <Check aria-hidden="true" className="size-3.5" />
                          <span>{t('knowledge.save')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={savingEdit}
                          onClick={() => cancelEdit(fact.id)}
                        >
                          <X aria-hidden="true" className="size-3.5" />
                          <span>{t('knowledge.cancel')}</span>
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="break-words font-medium text-foreground">{fact.statement}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="neutral">{t(`source.${fact.source}`)}</Badge>
                          <span className="tabular-nums">
                            {t('knowledge.learned', {
                              date: format.dateTime(new Date(fact.learnedAt), {
                                dateStyle: 'medium',
                              }),
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          ref={(node) => {
                            editButtonRefs.current[fact.id] = node;
                          }}
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('knowledge.editButton')}
                          disabled={isDeleting}
                          onClick={() => startEdit(fact)}
                          className="size-8"
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('knowledge.deleteButton')}
                          loading={isDeleting}
                          onClick={() => void handleDelete(fact.id)}
                          className="size-8 text-destructive hover:text-destructive"
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
