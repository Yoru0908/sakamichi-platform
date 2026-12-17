/** Blog App — main entry point, view switching based on hash route */

import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { useBlogRouter } from './useBlogRouter';
import BlogGrid from './BlogGrid';
import MemberPage from './MemberPage';
import BlogDetail from './BlogDetail';
import { GROUPS, type GroupKey, getApiBaseUrl } from './blog-config';

const BlogStats = lazy(() => import('./BlogStats'));
const BlogInteractions = lazy(() => import('./BlogInteractions'));

type TabId = 'blog' | 'stats' | 'interactions';

export default function BlogApp() {
  const { route: current, navigate } = useBlogRouter();
  // Keep the previous list mounted while reading, including loaded pages and filters.
  const [listing, setListing] = useState(current.view === 'detail' ? null : current);
  const reading = current.view === 'detail';
  const route = reading && listing ? listing : current;
  useEffect(() => {
    if (!reading) {
      setListing(current);
      const top = history.state?.blogScroll;
      if (typeof top === 'number') {
        const frame = requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }));
        return () => cancelAnimationFrame(frame);
      }
    }
  }, [current, reading]);
  const [activeTab, setActiveTab] = useState<TabId>('blog');
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // Map route view to tab
  useEffect(() => {
    if (route.view === 'grid' || route.view === 'member' || route.view === 'detail') {
      setActiveTab('blog');
    }
  }, [route.view]);

  // Expose API base for any remaining legacy scripts
  useEffect(() => {
    (window as any).API_BASE_URL = getApiBaseUrl();
  }, []);

  const handleGroupClick = useCallback((group: string) => {
    setSearchQuery('');
    if (searchRef.current) searchRef.current.value = '';
    navigate(`#${group}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigate]);

  const handleTabSwitch = useCallback((tab: TabId) => {
    setActiveTab(tab);
    if (tab === 'blog') {
      navigate(`#${route.group || 'all'}`);
    }
  }, [navigate, route.group]);

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setSearchQuery((e.target as HTMLInputElement).value.trim());
    }
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    if (searchRef.current) searchRef.current.value = '';
  }, []);

  const detail = reading && current.blogId ? (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
      <BlogDetail blogId={current.blogId} onNavigate={navigate} />
    </div>
  ) : null;
  if (!listing && reading) return detail;

  if (route.view === 'member' && route.member) {
    return <>
      <div hidden={reading} style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
        <MemberPage member={route.member} group={route.group} onNavigate={navigate} />
      </div>
      {detail}
    </>;
  }

  // Grid view with compact inline navigation (matches original layout)
  return (
    <>
    <div hidden={reading} className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
      {/* Compact inline nav — same pattern as original */}
      <div className="blog-inline-nav">
        {!reading && <h1 className="blog-page-title">坂道博客翻译</h1>}
        <div className="blog-nav-toolbar">
          <div className="blog-pills-row">
            {/* Group pills */}
            <div
              className={`group-pill ${route.group === 'all' && activeTab === 'blog' ? 'active' : ''}`}
              onClick={() => { handleTabSwitch('blog'); handleGroupClick('all'); }}
            >
              全部
            </div>
            {(Object.keys(GROUPS) as GroupKey[]).map(key => (
              <div
                key={key}
                className={`group-pill ${route.group === key && activeTab === 'blog' ? 'active' : ''}`}
                onClick={() => { handleTabSwitch('blog'); handleGroupClick(key); }}
              >
                {GROUPS[key].name}
              </div>
            ))}
            <span className="blog-pills-divider" />
            {/* View pills */}
            <div
              className={`blog-pill ${activeTab === 'stats' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('stats')}
            >
              数据统计
            </div>
            <div
              className={`blog-pill ${activeTab === 'interactions' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('interactions')}
            >
              关系分析
            </div>
          </div>
          <div className="blog-nav-actions">
            <input
              ref={searchRef}
              type="text"
              placeholder="搜索成员或标题..."
              className="blog-search-input"
              onKeyDown={handleSearchKeyDown}
            />
          </div>
        </div>
      </div>

      {/* Content area */}
      {activeTab === 'blog' && (
        <BlogGrid
          group={route.group}
          memberFilter={route.memberFilter}
          searchQuery={searchQuery}
          onClearSearch={handleClearSearch}
          onNavigate={navigate}
        />
      )}

      {activeTab === 'stats' && (
        <Suspense fallback={<div className="loading-state">正在加载统计组件...</div>}>
          <BlogStats />
        </Suspense>
      )}

      {activeTab === 'interactions' && (
        <Suspense fallback={<div className="loading-state">正在加载互动分析组件...</div>}>
          <BlogInteractions />
        </Suspense>
      )}
    </div>
    {detail}
    </>
  );
}
