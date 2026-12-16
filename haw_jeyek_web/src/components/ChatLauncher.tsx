import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchChatUnreadCount,
  type ChatConversationType,
} from '../api/chat.api';
import { connectSocket, type OrderSocket } from '../api/socket';
import { useAuthStore } from '../store/auth.store';
import ChatModal from './ChatModal';

interface ChatLauncherProps {
  conversationType: ChatConversationType;
  conversationId: string;
  otherName: string;
  otherAvatar?: string;
}

export default function ChatLauncher({
  conversationType,
  conversationId,
  otherName,
  otherAvatar,
}: ChatLauncherProps) {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const userId = user?._id ?? user?.id ?? '';
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadError, setUnreadError] = useState('');
  const isOpenRef = useRef(false);
  const clearUnread = useCallback(() => setUnreadCount(0), []);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const socket: OrderSocket = connectSocket(token);

    const matchesMessage = (message: {
      conversationType?: string;
      conversationId?: string;
      orderId?: string;
      onDemandId?: string;
      senderId?: string;
    }) => {
      const matches =
        message.conversationType === conversationType &&
        message.conversationId === conversationId;
      const matchesLegacy =
        conversationType === 'order'
          ? message.orderId === conversationId
          : message.onDemandId === conversationId;
      return (
        (matches || matchesLegacy) &&
        message.senderId !== userId
      );
    };

    const joinRoom = () => {
      socket.emit(
        'join_chat_room',
        { conversationType, conversationId },
        (response) => {
          if (active && !response.ok) {
            setUnreadError(response.error ?? 'Impossible de rejoindre le chat.');
          }
        },
      );
    };

    const handleMessage = (message: {
      conversationType?: string;
      conversationId?: string;
      orderId?: string;
      onDemandId?: string;
      senderId?: string;
    }) => {
      if (!matchesMessage(message) || isOpenRef.current) return;
      setUnreadCount((count) => count + 1);
    };

    const handleRead = (event: {
      conversationType: string;
      conversationId: string;
      readerId: string;
    }) => {
      if (
        event.conversationType === conversationType &&
        event.conversationId === conversationId &&
        event.readerId === userId
      ) {
        setUnreadCount(0);
      }
    };

    socket.on('connect', joinRoom);
    socket.on('chat_message', handleMessage);
    socket.on('chat_read', handleRead);
    if (socket.connected) joinRoom();
    else socket.connect();

    void fetchChatUnreadCount(conversationType, conversationId)
      .then((count) => {
        if (active && !isOpenRef.current) {
          setUnreadCount((current) => Math.max(current, count));
          setUnreadError('');
        }
      })
      .catch(() => {
        if (active) {
          setUnreadCount(0);
          setUnreadError('Impossible de charger les messages non lus.');
        }
      });

    return () => {
      active = false;
      socket.off('connect', joinRoom);
      socket.off('chat_message', handleMessage);
      socket.off('chat_read', handleRead);
      if (socket.connected) {
        socket.emit('leave_chat_room', { conversationType, conversationId });
      }
    };
  }, [conversationId, conversationType, token, userId]);

  function openChat() {
    isOpenRef.current = true;
    setUnreadCount(0);
    setIsOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={openChat}
        className="relative inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-brand-yellow px-4 py-2 text-sm font-black text-ink-black shadow-sm hover:bg-brand-orange"
      >
        <svg
          aria-hidden="true"
          className="h-[18px] w-[18px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" />
        </svg>
        Chat
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} message${unreadCount > 1 ? 's' : ''} non lu${unreadCount > 1 ? 's' : ''}`}
            className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[10px] font-black text-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {unreadError && (
        <p role="status" className="mt-1 text-xs font-semibold text-danger">
          {unreadError}
        </p>
      )}
      {isOpen && (
        <ChatModal
          conversationType={conversationType}
          conversationId={conversationId}
          otherName={otherName}
          otherAvatar={otherAvatar}
          onClose={() => setIsOpen(false)}
          onRead={clearUnread}
        />
      )}
    </>
  );
}
