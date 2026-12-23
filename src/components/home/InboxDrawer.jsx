import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { inboxApi, formatMediaUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Bell,
  MessageSquare,
  Check,
  Send,
  ArrowLeft,
  Loader2,
  X,
  Plus,
} from 'lucide-react';

function formatTimeAgo(iso) {
  if (!iso) return '';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const InboxDrawer = ({
  initialTab = 'notifications',
  initialPeer = '',
  onClose,
  onUnreadUpdate,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(initialTab); // 'notifications' | 'messages'
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(true);

  const [conversations, setConversations] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [selectedPeer, setSelectedPeer] = useState(initialPeer);
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [newRecipient, setNewRecipient] = useState('');
  const [showNewChatInput, setShowNewChatInput] = useState(false);

  const loadInboxData = useCallback(async () => {
    try {
      const [notifRes, msgRes] = await Promise.all([
        inboxApi.getNotifications().catch(() => ({ notifications: [], unreadCount: 0 })),
        inboxApi.getConversations().catch(() => ({ conversations: [], unreadCount: 0 })),
      ]);
      const notifList = Array.isArray(notifRes?.notifications) ? notifRes.notifications : [];
      const convList = Array.isArray(msgRes?.conversations) ? msgRes.conversations : [];
      setNotifications(notifList);
      setConversations(convList);
      if (onUnreadUpdate) {
        onUnreadUpdate({
          notifications: notifRes?.unreadCount || 0,
          messages: msgRes?.unreadCount || 0,
        });
      }
    } finally {
      setLoadingNotifs(false);
      setLoadingConvs(false);
    }
  }, [onUnreadUpdate]);

  useEffect(() => {
    loadInboxData();
  }, [loadInboxData]);

  const openThread = useCallback(async (peerUsername) => {
    if (!peerUsername) return;
    setSelectedPeer(peerUsername);
    setLoadingThread(true);
    try {
      const res = await inboxApi.getThread(peerUsername);
      if (res?.success && Array.isArray(res.messages)) {
        setThreadMessages(res.messages);
      } else {
        setThreadMessages([]);
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.peerUsername.toLowerCase() === peerUsername.toLowerCase()
            ? { ...c, unreadCount: 0 }
            : c
        )
      );
    } catch (_) {
      setThreadMessages([]);
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    if (initialPeer) {
      setActiveTab('messages');
      openThread(initialPeer);
    }
  }, [initialPeer, openThread]);

  const handleMarkAllRead = async () => {
    try {
      await inboxApi.markNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      if (onUnreadUpdate) {
        onUnreadUpdate((prev) => ({ ...prev, notifications: 0 }));
      }
    } catch (_) {}
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      inboxApi.markNotificationsRead(notif.id).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
    }
    if (notif.type === 'message' && notif.actorUsername) {
      setActiveTab('messages');
      openThread(notif.actorUsername);
      return;
    }
    if (notif.linkPath) {
      if (onClose) onClose();
      navigate(notif.linkPath);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const targetPeer = (selectedPeer || newRecipient).replace(/^u\//i, '').replace(/^@/, '').trim();
    const content = composerText.trim();
    if (!targetPeer || !content || sendingMsg) return;

    setSendingMsg(true);
    try {
      const res = await inboxApi.sendMessage({ recipientUsername: targetPeer, content });
      if (res?.success && res.directMessage) {
        setThreadMessages((prev) => [...prev, res.directMessage]);
        setComposerText('');
        setShowNewChatInput(false);
        setSelectedPeer(targetPeer);
        loadInboxData();
      }
    } catch (_) {
      // ignore
    } finally {
      setSendingMsg(false);
    }
  };

  const handleStartNewConversation = (e) => {
    e.preventDefault();
    const clean = newRecipient.replace(/^u\//i, '').replace(/^@/, '').trim();
    if (!clean) return;
    setShowNewChatInput(false);
    setNewRecipient('');
    openThread(clean);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: '0.85rem',
          borderBottom: '1px solid #e2e8f0',
          marginBottom: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('notifications')}
          >
            <Bell size={14} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
            Notifications ({notifications.filter((n) => !n.isRead).length})
          </button>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'messages' ? 'active' : ''}`}
            onClick={() => setActiveTab('messages')}
          >
            <MessageSquare size={14} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
            Messages
          </button>
        </div>
        {onClose && (
          <button type="button" className="modal-close-icon-btn" onClick={onClose} aria-label="Close inbox">
            <X size={18} />
          </button>
        )}
      </div>

      {/* TAB 1: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1, overflowY: 'auto' }}>
          {notifications.some((n) => !n.isRead) && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.25rem' }}>
              <button type="button" className="auth-link" style={{ fontSize: '0.8rem' }} onClick={handleMarkAllRead}>
                <Check size={13} style={{ marginRight: '0.25rem', verticalAlign: 'middle' }} />
                Mark all read
              </button>
            </div>
          )}

          {loadingNotifs ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Loader2 size={22} className="animate-spin" color="#008751" />
            </div>
          ) : notifications.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b', fontSize: '0.88rem' }}>
              No notifications yet. Replies, awards, followers, and direct messages will appear here.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'flex-start',
                  padding: '0.75rem',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: n.isRead ? '#ffffff' : '#f0fdf4',
                  cursor: 'pointer',
                }}
              >
                <div className="reddit-avatar-circle" style={{ width: 34, height: 34, flexShrink: 0 }}>
                  {n.actorAvatar ? (
                    <img src={formatMediaUrl(n.actorAvatar)} alt={n.actorUsername} className="reddit-avatar-img" />
                  ) : (
                    <span className="reddit-avatar-letter">{(n.actorUsername || 'N').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>{n.title}</div>
                  {n.body && (
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: '#475569',
                        marginTop: '0.2rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {n.body}
                    </div>
                  )}
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                    {formatTimeAgo(n.createdAt)}
                  </div>
                </div>
                {!n.isRead && (
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#008751', marginTop: '0.35rem', flexShrink: 0 }} />
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: DIRECT MESSAGES */}
      {activeTab === 'messages' && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '320px' }}>
          {!selectedPeer ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569' }}>
                  Conversations
                </span>
                <button
                  type="button"
                  className="btn-profile-secondary"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                  onClick={() => setShowNewChatInput((prev) => !prev)}
                >
                  <Plus size={13} />
                  <span>New Message</span>
                </button>
              </div>

              {showNewChatInput && (
                <form onSubmit={handleStartNewConversation} style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.75rem' }}>
                  <input
                    type="text"
                    className="explore-search-field"
                    style={{ flex: 1, padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                    placeholder="Enter username (e.g. adelekepaul)"
                    value={newRecipient}
                    onChange={(e) => setNewRecipient(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="btn-profile-primary" style={{ padding: '0.4rem 0.75rem' }}>
                    Chat
                  </button>
                </form>
              )}

              {loadingConvs ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                  <Loader2 size={22} className="animate-spin" color="#008751" />
                </div>
              ) : conversations.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b', fontSize: '0.88rem' }}>
                  No direct messages yet. Click &ldquo;New Message&rdquo; or message an author from their profile.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', overflowY: 'auto' }}>
                  {conversations.map((conv) => (
                    <div
                      key={conv.peerUsername}
                      onClick={() => openThread(conv.peerUsername)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.7rem',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        cursor: 'pointer',
                        backgroundColor: conv.unreadCount > 0 ? '#f0fdf4' : '#ffffff',
                      }}
                    >
                      <div className="reddit-avatar-circle" style={{ width: 36, height: 36 }}>
                        {conv.peerAvatar ? (
                          <img src={formatMediaUrl(conv.peerAvatar)} alt={conv.peerUsername} className="reddit-avatar-img" />
                        ) : (
                          <span className="reddit-avatar-letter">{(conv.peerName || conv.peerUsername || 'U').charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                            u/{conv.peerUsername}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {formatTimeAgo(conv.updatedAt)}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.8rem',
                            color: '#475569',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {conv.lastMessage}
                        </div>
                      </div>
                      {conv.unreadCount > 0 && (
                        <span
                          style={{
                            background: '#008751',
                            color: '#fff',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            borderRadius: '999px',
                            padding: '0.1rem 0.45rem',
                          }}
                        >
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '300px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingBottom: '0.6rem', borderBottom: '1px solid #e2e8f0', marginBottom: '0.65rem' }}>
                <button
                  type="button"
                  className="modal-close-icon-btn"
                  onClick={() => setSelectedPeer('')}
                  title="Back to conversations"
                >
                  <ArrowLeft size={16} />
                </button>
                <span
                  style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a', cursor: 'pointer' }}
                  onClick={() => {
                    if (onClose) onClose();
                    navigate(`/u/${selectedPeer}`);
                  }}
                >
                  u/{selectedPeer}
                </span>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem', maxHeight: '300px' }}>
                {loadingThread ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
                    <Loader2 size={20} className="animate-spin" color="#008751" />
                  </div>
                ) : threadMessages.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b', fontSize: '0.84rem' }}>
                    Start a conversation with u/{selectedPeer}.
                  </div>
                ) : (
                  threadMessages.map((m) => {
                    const isMe = m.senderUsername?.toLowerCase() === user?.username?.toLowerCase();
                    return (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: isMe ? 'flex-end' : 'flex-start',
                          maxWidth: '80%',
                          padding: '0.55rem 0.85rem',
                          borderRadius: '12px',
                          backgroundColor: isMe ? '#008751' : '#f1f5f9',
                          color: isMe ? '#ffffff' : '#0f172a',
                          fontSize: '0.86rem',
                          lineHeight: 1.45,
                        }}
                      >
                        <div>{m.content}</div>
                        <div style={{ fontSize: '0.68rem', opacity: 0.75, marginTop: '0.2rem', textAlign: 'right' }}>
                          {formatTimeAgo(m.createdAt)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  className="explore-search-field"
                  style={{ flex: 1, padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  placeholder={`Message u/${selectedPeer}...`}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn-profile-primary"
                  disabled={!composerText.trim() || sendingMsg}
                >
                  {sendingMsg ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InboxDrawer;
