import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, useOutletContext } from 'react-router-dom';
import { searchApi, formatMediaUrl } from '../services/api';
import { RightPanel } from '../components/home/RightPanel';
import PostMediaImage from '../components/common/PostMediaImage';
import {
  Search,
  FileText,
  Users,
  User,
  MessageSquare,
  Flame,
  Check,
  Plus,
  Loader2,
  ArrowRight,
} from 'lucide-react';

export const SearchPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const context = useOutletContext() || {};
  const {
    userDeskIds = [],
    onToggleJoinDesk,
    recentPosts = [],
    savedPosts = [],
    canonicalDesks = [],
    onClearRecent,
    onRecordRecentView,
  } = context;

  const urlQuery = searchParams.get('q') || '';
  const [inputVal, setInputVal] = useState(urlQuery);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'posts' | 'communities' | 'users'
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState({ posts: [], communities: [], users: [] });

  useEffect(() => {
    setInputVal(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const q = urlQuery.trim();
    if (!q) {
      setResults({ posts: [], communities: [], users: [] });
      return;
    }

    let active = true;
    setLoading(true);
    searchApi
      .searchContent(q, 'all', 25)
      .then((res) => {
        if (!active || !res) return;
        setResults({
          posts: Array.isArray(res.posts) ? res.posts : [],
          communities: Array.isArray(res.communities) ? res.communities : [],
          users: Array.isArray(res.users) ? res.users : [],
        });
      })
      .catch(() => {
        if (active) setResults({ posts: [], communities: [], users: [] });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [urlQuery]);

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed) return;
    setSearchParams({ q: trimmed });
  };

  const totalMatches =
    results.posts.length + results.communities.length + results.users.length;

  return (
    <>
      <main className="reddit-main-feed animate-fade-in" aria-label="Search Results">
        {/* Search Header & Bar */}
        <div className="reddit-route-header-banner" style={{ marginBottom: '1rem' }}>
          <div className="route-banner-icon-badge" style={{ background: '#e6f6ee', color: '#008751', border: '1px solid #bbf7d0' }}>
            <Search size={22} />
          </div>
          <div className="route-banner-content" style={{ flex: 1 }}>
            <div className="route-banner-tag-row">
              <span className="route-banner-tag">PLATFORM SEARCH</span>
              {urlQuery && (
                <span className="route-banner-subtag">• {totalMatches} results</span>
              )}
            </div>
            <h1 className="route-banner-title">
              {urlQuery ? `Results for "${urlQuery}"` : 'Search NewsCuddle'}
            </h1>
            <form onSubmit={handleSearchFormSubmit} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
              <input
                type="text"
                className="explore-search-field"
                style={{
                  flex: 1,
                  padding: '0.55rem 0.9rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                }}
                placeholder="Search posts, #hashtags, c/communities, or u/people..."
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
              />
              <button type="submit" className="btn-profile-primary">
                <span>Search</span>
                <ArrowRight size={15} />
              </button>
            </form>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="explore-tabs-row" style={{ marginBottom: '1rem', flexWrap: 'wrap', gap: '0.45rem' }}>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            All ({totalMatches})
          </button>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'posts' ? 'active' : ''}`}
            onClick={() => setActiveTab('posts')}
          >
            <FileText size={14} style={{ marginRight: '0.3rem', verticalAlign: 'middle' }} />
            Posts ({results.posts.length})
          </button>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'communities' ? 'active' : ''}`}
            onClick={() => setActiveTab('communities')}
          >
            <Users size={14} style={{ marginRight: '0.3rem', verticalAlign: 'middle' }} />
            Communities ({results.communities.length})
          </button>
          <button
            type="button"
            className={`explore-tab-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <User size={14} style={{ marginRight: '0.3rem', verticalAlign: 'middle' }} />
            People ({results.users.length})
          </button>
        </div>

        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '2.5rem' }}>
            <Loader2 size={28} className="animate-spin" color="#008751" />
          </div>
        )}

        {!loading && urlQuery && totalMatches === 0 && (
          <div className="saved-empty-card">
            <div className="saved-empty-icon-wrap">
              <Search size={28} />
            </div>
            <h3 className="saved-empty-title">No results found</h3>
            <p className="saved-empty-text">
              No posts, communities, or authors matched &ldquo;{urlQuery}&rdquo;. Try another keyword or browse Explore.
            </p>
            <button
              type="button"
              className="btn-profile-primary"
              style={{ marginTop: '0.85rem' }}
              onClick={() => navigate('/explore')}
            >
              Explore Communities
            </button>
          </div>
        )}

        {/* Communities Results */}
        {!loading && (activeTab === 'all' || activeTab === 'communities') && results.communities.length > 0 && (
          <section style={{ marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.6rem' }}>
              Communities
            </h2>
            <div className="explore-cards-grid">
              {results.communities.map((comm) => {
                const isJoined = userDeskIds.includes(comm.id) || userDeskIds.includes(comm.slug) || userDeskIds.includes(comm.name);
                return (
                  <div
                    key={comm.id || comm.slug}
                    className="explore-community-card"
                    onClick={() => navigate(`/c/${comm.slug}`)}
                  >
                    <div className="explore-card-body">
                      <div className="explore-card-header">
                        <div className="explore-avatar-circle" style={{ backgroundColor: '#e6f6ee', color: '#008751' }}>
                          <Users size={17} />
                        </div>
                        <div className="explore-header-text">
                          <span className="explore-comm-name">{comm.name}</span>
                          <span className="explore-comm-label">{comm.label}</span>
                        </div>
                        <button
                          type="button"
                          className={`explore-join-btn ${isJoined ? 'joined' : 'join'}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onToggleJoinDesk) onToggleJoinDesk(comm.id || comm.slug);
                          }}
                        >
                          {isJoined ? <><Check size={13} /><span>Joined</span></> : <><Plus size={13} /><span>Join</span></>}
                        </button>
                      </div>
                      <p className="explore-comm-desc">{comm.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* People Results */}
        {!loading && (activeTab === 'all' || activeTab === 'users') && results.users.length > 0 && (
          <section style={{ marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.6rem' }}>
              People
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.75rem' }}>
              {results.users.map((u) => (
                <div
                  key={u.id || u.username}
                  className="reddit-post-card"
                  style={{ cursor: 'pointer', padding: '0.9rem 1rem' }}
                  onClick={() => navigate(`/u/${u.username}`)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="reddit-avatar-circle" style={{ width: 40, height: 40 }}>
                      {u.avatarUrl ? (
                        <img src={formatMediaUrl(u.avatarUrl)} alt={u.username} className="reddit-avatar-img" />
                      ) : (
                        <span className="reddit-avatar-letter">{(u.displayName || u.username || 'U').charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{u.displayName}</div>
                      <div style={{ fontSize: '0.8rem', color: '#008751', fontWeight: 600 }}>u/{u.username}</div>
                    </div>
                  </div>
                  {u.bio && (
                    <p style={{ marginTop: '0.55rem', fontSize: '0.82rem', color: '#475569', lineHeight: 1.45 }}>
                      {u.bio}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Posts Results */}
        {!loading && (activeTab === 'all' || activeTab === 'posts') && results.posts.length > 0 && (
          <section>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.6rem' }}>
              Posts
            </h2>
            <div className="reddit-posts-stream">
              {results.posts.map((post) => {
                const postDetailPath = `/post/${post.postCode || post.id}`;
                return (
                  <article
                    key={post.id}
                    className="reddit-post-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (onRecordRecentView) onRecordRecentView(post);
                      navigate(postDetailPath, { state: { post } });
                    }}
                  >
                    <div className="reddit-post-header">
                      <div className="post-header-left">
                        <span className="community-name-link">
                          {post.deskSlug || (post.author ? `u/${post.author}` : 'c/feed')}
                        </span>
                        <span className="post-meta-dot">•</span>
                        <span className="post-meta-author">u/{post.author || 'member'}</span>
                      </div>
                    </div>
                    <h3 className="reddit-post-title">{post.title}</h3>
                    {post.summary && <p className="reddit-post-summary">{post.summary}</p>}
                    {(post.mediaUrl || post.imageUrl) && (
                      <PostMediaImage
                        src={post.mediaUrl || post.imageUrl}
                        alt={post.title}
                        postDetailPath={postDetailPath}
                        enablePreview={false}
                      />
                    )}
                    <div className="reddit-post-footer" style={{ marginTop: '0.65rem' }}>
                      <div className="post-action-pill vote-pill">
                        <Flame size={15} color="#008751" />
                        <span>{post.upvotes || 0}</span>
                      </div>
                      <div className="post-action-pill comment-pill">
                        <MessageSquare size={15} />
                        <span>{post.commentsCount || 0} comments</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <RightPanel
        mode="explore"
        recentPosts={recentPosts}
        onClearRecent={onClearRecent}
        savedPosts={savedPosts}
        canonicalDesks={canonicalDesks}
        onSelectPost={(post) => {
          if (!post || !post.id) return;
          navigate(`/post/${post.postCode || post.id}`, { state: { post } });
        }}
      />
    </>
  );
};

export default SearchPage;
