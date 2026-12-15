import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  fetchChatMessages,
  markChatMessagesRead,
  sendChatMessage,
  type ChatConversationType,
  type ChatMessage,
} from '../api/chat.api';
import {
  connectSocket,
  type ChatReadEvent,
  type ChatTypingEvent,
  type OrderSocket,
} from '../api/socket';
import { useAuthStore } from '../store/auth.store';

interface ChatModalProps {
  conversationType: ChatConversationType;
  conversationId: string;
  otherName: string;
  onClose: () => void;
  onRead: () => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Une erreur est survenue pendant le chargement du chat.';
}

function matchesConversation(
  message: ChatMessage,
  type: ChatConversationType,
  conversationId: string,
): boolean {
  if (
    message.conversationId === conversationId &&
    message.conversationType === type
  ) {
    return true;
  }
  return type === 'order'
    ? message.orderId === conversationId
    : message.onDemandId === conversationId;
}

function messageId(message: ChatMessage): string {
  return message._id || message.id || '';
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (date.toDateString() === yesterday.toDateString()) return 'Hier';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ChatModal({
  conversationType,
  conversationId,
  otherName,
  onClose,
  onRead,
}: ChatModalProps) {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const userId = user?._id ?? user?.id ?? '';
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const socketRef = useRef<OrderSocket | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const otherTypingTimerRef = useRef<number | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!token) return;

    let active = true;
    const socket = connectSocket(token);
    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit(
        'join_chat_room',
        { conversationType, conversationId },
        (response) => {
          if (active && !response.ok) {
            setError(response.error ?? 'Impossible de rejoindre le chat.');
          }
        },
      );
    };

    const handleMessage = (message: ChatMessage) => {
      if (!matchesConversation(message, conversationType, conversationId)) {
        return;
      }

      setMessages((current) =>
        current.some((item) => messageId(item) === messageId(message))
          ? current
          : [...current, message],
      );
      if (message.senderId !== userId) {
        onRead();
        void markChatMessagesRead(conversationType, conversationId).catch(
          (readError: unknown) => {
            if (active) setError(getErrorMessage(readError));
          },
        );
      }
    };

    const handleTyping = (event: ChatTypingEvent) => {
      if (
        event.conversationType !== conversationType ||
        event.conversationId !== conversationId ||
        event.userId === userId
      ) {
        return;
      }
      setIsOtherTyping(event.isTyping);
      if (otherTypingTimerRef.current !== null) {
        window.clearTimeout(otherTypingTimerRef.current);
      }
      if (event.isTyping) {
        otherTypingTimerRef.current = window.setTimeout(
          () => setIsOtherTyping(false),
          1800,
        );
      }
    };

    const handleRead = (event: ChatReadEvent) => {
      if (
        event.conversationType !== conversationType ||
        event.conversationId !== conversationId ||
        event.readerId === userId
      ) {
        return;
      }
      setMessages((current) =>
        current.map((message) =>
          message.senderId === userId ? { ...message, isRead: true } : message,
        ),
      );
    };

    const handleConnectError = () => {
      if (active) setError('Connexion au chat interrompue. Nouvelle tentative…');
    };

    socket.on('chat_message', handleMessage);
    socket.on('chat_typing', handleTyping);
    socket.on('chat_read', handleRead);
    socket.on('connect', joinRoom);
    socket.on('connect_error', handleConnectError);
    if (socket.connected) joinRoom();
    else socket.connect();

    void fetchChatMessages(conversationType, conversationId)
      .then((result) => {
        if (!active) return;
        setMessages(result);
        setError('');
        onRead();
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      socket.off('chat_message', handleMessage);
      socket.off('chat_typing', handleTyping);
      socket.off('chat_read', handleRead);
      socket.off('connect', joinRoom);
      socket.off('connect_error', handleConnectError);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      if (otherTypingTimerRef.current !== null) {
        window.clearTimeout(otherTypingTimerRef.current);
      }
      socketRef.current = null;
    };
  }, [conversationId, conversationType, onRead, token, userId]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOtherTyping]);

  function emitTyping(isTyping: boolean) {
    socketRef.current?.emit('chat_typing', {
      conversationType,
      conversationId,
      isTyping,
    });
  }

  function handleTextChange(value: string) {
    setText(value);
    emitTyping(value.trim().length > 0);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    if (value.trim()) {
      typingTimerRef.current = window.setTimeout(() => emitTyping(false), 900);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = text.trim();
    if (!message || sending) return;

    setSending(true);
    setError('');
    emitTyping(false);
    try {
      const savedMessage = await sendChatMessage(
        conversationType,
        conversationId,
        message,
      );
      setMessages((current) =>
        current.some((item) => messageId(item) === messageId(savedMessage))
          ? current
          : [...current, savedMessage],
      );
      setText('');
    } catch (sendError: unknown) {
      setError(getErrorMessage(sendError));
    } finally {
      setSending(false);
    }
  }

  if (!token) {
    return (
      <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4">
        <section
          role="alertdialog"
          aria-modal="true"
          className="w-full max-w-sm rounded-[20px] bg-white p-5 text-sm font-semibold text-danger shadow-xl"
        >
          Vous devez être connecté pour utiliser le chat.
          <button
            type="button"
            onClick={onClose}
            className="mt-4 block rounded-xl bg-ink-black px-4 py-2 font-bold text-white"
          >
            Fermer
          </button>
        </section>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hawjeyek-chat-title"
        className="flex h-[min(86vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] bg-[#F5F5F5] shadow-2xl sm:rounded-[24px]"
      >
        <header className="flex items-center gap-3 bg-white px-4 py-3 shadow-sm">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-yellow to-brand-orange text-ink-black">
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="hawjeyek-chat-title"
              className="truncate text-sm font-black text-ink-black"
            >
              {otherName}
            </h2>
            <p className="text-[11px] font-semibold text-text-secondary">
              {conversationType === 'order'
                ? 'Chat de la commande'
                : 'Chat de la livraison'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le chat"
            className="grid h-10 w-10 place-items-center rounded-full text-xl font-bold text-text-secondary hover:bg-surface"
          >
            ×
          </button>
        </header>

        {error && (
          <p
            role="alert"
            className="mx-3 mt-3 rounded-xl border border-danger/20 bg-danger/10 p-3 text-xs font-semibold text-danger"
          >
            {error}
          </p>
        )}

        <div
          className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4"
          aria-live="polite"
        >
          {loading ? (
            <div className="grid h-full place-items-center">
              <span
                role="status"
                aria-label="Chargement des messages"
                className="h-8 w-8 animate-spin rounded-full border-[3px] border-brand-yellow/40 border-t-brand-dark"
              />
            </div>
          ) : messages.length === 0 ? (
            <div className="grid h-full place-items-center px-6 text-center">
              <div>
                <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-yellow/20 text-3xl text-brand-dark">
                  💬
                </span>
                <p className="mt-4 font-black text-ink-black">Aucun message</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Commencez la conversation avec {otherName}.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {messages.map((message, index) => {
                const mine = message.senderId === userId;
                const previous = messages[index - 1];
                const showDate =
                  !previous ||
                  new Date(previous.createdAt).toDateString() !==
                    new Date(message.createdAt).toDateString();
                return (
                  <div key={messageId(message)}>
                    {showDate && (
                      <div className="my-3 text-center">
                        <span className="rounded-full bg-white px-3 py-1 text-[10px] font-bold text-text-secondary shadow-sm">
                          {formatDate(message.createdAt)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`flex items-end gap-2 ${
                        mine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!mine && (
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-yellow to-brand-orange text-xs font-black text-ink-black">
                          {otherName.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div
                        className={`max-w-[78%] rounded-[18px] px-3.5 py-2.5 shadow-sm ${
                          mine
                            ? 'rounded-br-[5px] bg-gradient-to-br from-brand-yellow to-brand-orange text-ink-black'
                            : 'rounded-bl-[5px] bg-white text-ink-black'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words text-sm leading-5">
                          {message.message}
                        </p>
                        <div className="mt-1 flex items-center justify-end gap-1">
                          <span className="text-[10px] font-semibold opacity-60">
                            {formatTime(message.createdAt)}
                          </span>
                          {mine && (
                            <span
                              aria-label={message.isRead ? 'Lu' : 'Envoyé'}
                              className="text-[11px] font-black opacity-70"
                            >
                              {message.isRead ? '✓✓' : '✓'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {isOtherTyping && (
                <p className="pl-9 text-xs font-semibold text-text-secondary">
                  {otherName} écrit…
                </p>
              )}
              <div ref={endOfMessagesRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex items-end gap-2 bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(0,0,0,0.05)]"
        >
          <textarea
            value={text}
            onChange={(event) => handleTextChange(event.target.value)}
            onBlur={() => emitTyping(false)}
            placeholder="Écrivez un message…"
            aria-label="Votre message"
            maxLength={1000}
            rows={1}
            className="max-h-28 min-h-11 flex-1 resize-y rounded-[22px] bg-[#F5F5F5] px-4 py-3 text-sm font-medium text-ink-black outline-none placeholder:text-text-tertiary focus:ring-2 focus:ring-brand-yellow"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Envoyer le message"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-yellow to-brand-orange text-ink-black shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? (
              <span
                role="status"
                className="h-5 w-5 animate-spin rounded-full border-2 border-black/25 border-t-black"
              />
            ) : (
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m22 2-7 20-4-9-9-4Z" />
                <path d="M22 2 11 13" />
              </svg>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
