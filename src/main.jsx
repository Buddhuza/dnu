import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import preparedUpdate from '../data/prepared-update.json';
import archivedImportReference from '../data/daily-update-2026-10-24.json';
import preparedSources from '../sources.json';
import publishedSiteConfig from '../data/site-config.json';
import SiteManager from './SiteManager.jsx';
import NativeCollection from './NativeCollection.jsx';
import EditionCalendar from './EditionCalendar.jsx';
import { archiveSnapshotFromPayload } from './archiveSnapshot.js';
import { editionDateKey, listArchives, loadArchive, loadArchiveSnapshots, saveArchive, unlockArchive, deleteArchive } from './editionArchive.js';
import { archivedEditionDate, archivedStoriesFromRows, findArchivedDuplicate } from './archiveDuplicates.js';
import { keepPlannedEditionDate, keepWorkingEditionAfterArchive, nextWorkingEditionTimestamp } from './workingEditionDate.js';
import AddArticlesDialog from './AddArticlesDialog.jsx';
import ImportSpreadsheetDialog from './ImportSpreadsheetDialog.jsx';
import EditorLoginDialog from './EditorLoginDialog.jsx';
import MoveStoryDialog from './MoveStoryDialog.jsx';
import SendGmailDialog from './SendGmailDialog.jsx';
import { normalizeSiteConfig, displaySiteContent, displaySources, moveArticleInConfig, toggleLeadStoryInConfig, addCustomArticleInConfig, extendSiteConfigForImportedPlacements, canonicalArticleUrl } from './siteConfig.js';
import { appendScrapedEdition, latestCollectionArticles, mergeImportedArticles, removeStoryFromEdition, removeStoryFromConfig } from './editionActions.js';
import { orderedSubsections, leadRegionalHeadings } from './newsSections.js';
import { assignSectionsToColumns } from './sectionLayout.js';
import { ensureRequiredLeads } from './weekendEdition.js';
import { editionNotice } from './editionNotice.js';
import { createReportDocxFromTemplate } from './docxBuilder.js';
import { reportFilename } from './reportFilename.js';
import { reportEndDateLabel, reportNumericDateLabel, reportShortDateLabel } from './reportDate.js';
import { parseEditedArticleDate } from './articleDateEdit.js';
import { reportStoryText } from './reportText.js';
import { splitOsceMentions } from './osceHighlight.js';
import { mayApplyRemoteEdition } from './sharedRefresh.js';
import { duplicateGroups, duplicateGroupHue } from './storyDuplicates.js';
import { storyOrigin } from './storyOrigin.js';
import { contributorFromUser, contributorHue, storyAttributionStyle, storySourceLabel } from './storyAttribution.js';
import { disclaimerFirst, disclaimerSecond } from './disclaimer.js';
import { countCoveredCountries } from './collectionSummary.js';
import { formatViennaDateTime } from './viennaTime.js';
import { emailSubject } from './emailUpdate.js';
import { waitForGmailDelivery } from './gmailDelivery.js';
import { loadSelectedRecipients, saveSelectedRecipients } from './recipientStore.js';
import { loadFullArticle } from './articleBodyClient.js';
import { getStoredArticleBody, storeArticleBodies } from './articleBodyStore.js';
import { loadEditorProfile, loadSharedBody, loadSharedEdition, publishSharedEdition, sharedClient, sharedPayload } from './sharedEdition.js';
import { emptyEdition } from './emptyEdition.js';
import { createSpreadsheet, spreadsheetRow } from './spreadsheetExport.js';
import { reportHeadingLabel } from './reportLabels.js';
import { useEscapeToClose } from './useEscapeToClose.js';
import { apiUrl } from './apiUrl.js';
import { githubCollectionStatus } from './githubCollection.js';
import { clearNativeDraft } from './nativeDraftCache.js';
import { dismissRejectedStory } from './rejectedReview.js';
import ScrapeLog from './ScrapeLog.jsx';
import { normalizePersonalAppearance, withPersonalAppearance } from './personalAppearance.js';
import { recordAddedArticle, recordEditorialDecision, recordEditorialRejection } from './editorialLearning.js';
import DeleteReasonPicker from './DeleteReasonPicker.jsx';
import { completedNoticeMs, showScrapeNotice } from './scrapeNotice.js';
import './styles.css';

const readStored = (key, fallback, legacyKey) => {
  try { return JSON.parse(localStorage.getItem(key) ?? (legacyKey ? localStorage.getItem(legacyKey) : null)) ?? fallback; } catch { return fallback; }
};
const dateLabel = formatViennaDateTime;
const sharedEnabled = Boolean(sharedClient);
const githubCollectionMode = typeof window !== 'undefined' && window.DNU_COLLECTION_MODE === 'github';
const importedUpdateKey = 'dnu-imported-update-v1';
const importBackupKey = 'dnu-before-import-v1';
const blankEditionResetKey = `dnu-empty-edition-reset-${preparedUpdate.checkedAt}`;
if (!sharedEnabled && preparedUpdate.emptyPrepared && !localStorage.getItem(blankEditionResetKey)) {
  localStorage.removeItem(importedUpdateKey);
  localStorage.removeItem(importBackupKey);
  localStorage.removeItem('dnu-excluded-story-ids-v1');
  localStorage.removeItem('dnu-current-edition-v1');
  const savedSettings = readStored('dnu-site-settings-v1', null);
  if (savedSettings) localStorage.setItem('dnu-site-settings-v1', JSON.stringify({
    ...savedSettings, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {}
  }));
  localStorage.setItem(blankEditionResetKey, '1');
}
const compactSectionLabels = {
  'Lead stories': 'LEAD',
  'South Eastern Europe': 'SEE',
  'Eastern Europe': 'EE',
  'South Caucasus': 'SC',
  'Central Asia': 'CA',
  Miscellaneous: 'MISCL'
};

function StoryBadges({ article }) {
  if (!article.addedBy && !article.editedBy) return null;
  const badge = (person, label) => person && <span key={label} className="story-contributor-badge" style={{ '--story-hue': contributorHue(person) }}>{label} {person.name}</span>;
  return <div className="story-contributors">
    {badge(article.addedBy, `Added via ${storySourceLabel(storyOrigin(article))} by`)}
    {badge(article.editedBy, 'Edited by')}
  </div>;
}

function scrollReportTo(target, gap) {
  const scroller = target.closest('.daily-scroll');
  if (!scroller) return;
  const zoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  if (getComputedStyle(scroller).overflowY === 'visible') {
    const headingHeight = document.querySelector('.daily-heading')?.getBoundingClientRect().height || 0;
    window.scrollTo({ top: window.scrollY + (target.getBoundingClientRect().top - headingHeight - gap) / zoom, behavior: 'smooth' });
  } else {
    scroller.scrollTo({ top: scroller.scrollTop + (target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - gap) / zoom, behavior: 'smooth' });
  }
}

function App() {
  const [compiledAt, setCompiledAt] = useState(() => sharedEnabled ? null : readStored(importedUpdateKey, null)?.checkedAt || preparedUpdate.checkedAt || new Date().toISOString());
  const [config, setConfig] = useState(null);
  const [daily, setDaily] = useState(() => sharedEnabled ? null : readStored(importedUpdateKey, null));
  const [dismissedDuplicateIds, setDismissedDuplicateIds] = useState(() => new Set());
  const [archives, setArchives] = useState([]);
  const [archivesLoaded, setArchivesLoaded] = useState(false);
  const [activeArchive, setActiveArchive] = useState(null);
  const publicArchiveRequestRef = useRef('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarAnchorRef = useRef(null);
  useEffect(() => {
    if (!calendarOpen) return;
    const closeOutside = event => { if (!calendarAnchorRef.current?.contains(event.target)) setCalendarOpen(false); };
    const closeOnEscape = event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); setCalendarOpen(false); } };
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); window.removeEventListener('keydown', closeOnEscape); };
  }, [calendarOpen]);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [clearPromptOpen, setClearPromptOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  useEscapeToClose('archive-confirm-title', () => setArchiveConfirmOpen(false), archiveConfirmOpen && !archiveBusy);
  useEscapeToClose('archive-clear-title', () => setClearPromptOpen(false), clearPromptOpen && !archiveBusy);
  const liveBackupRef = useRef(null);
  const archiveActiveRef = useRef(false);
  const [importedMode, setImportedMode] = useState(() => !sharedEnabled && Boolean(readStored(importedUpdateKey, null)?.importedFromSpreadsheet));
  const [editorUser, setEditorUser] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [sendingGmail, setSendingGmail] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [selectedMailRecipients, setSelectedMailRecipients] = useState(null);
  const [sharedReady, setSharedReady] = useState(!sharedEnabled);
  const [sharedError, setSharedError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const sharedRevisionRef = useRef(0);
  const savedPayloadRef = useRef('');
  const pendingBodiesRef = useRef(null);
  const pendingPublishNoticeRef = useRef(null);
  const savingRef = useRef(false);
  const syncAgainRef = useRef(false);
  const [syncTick, setSyncTick] = useState(0);
  const importedModeRef = useRef(importedMode);
  const restoringImportRef = useRef(false);
  const [staticPreview, setStaticPreview] = useState(false);
  const [websiteSourceId, setWebsiteSourceId] = useState('');
  const [sourceDrawerOpen, setSourceDrawerOpen] = useState(false);
  const [sourceDrawerWidth, setSourceDrawerWidth] = useState(220);
  useEffect(() => {
    if (!sourceDrawerOpen) return;
    const closeOnEscape = event => { if (event.key === 'Escape') setSourceDrawerOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [sourceDrawerOpen]);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All sources');
  const [toast, setToast] = useState('');
  const [exportingSheet, setExportingSheet] = useState(false);
  const [spreadsheetResults, setSpreadsheetResults] = useState(null);
  useEscapeToClose('spreadsheet-results-title', () => setSpreadsheetResults(null), Boolean(spreadsheetResults));
  const [managing, setManaging] = useState(false);
  const [scrapingOpen, setScrapingOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState(null);
  const [scrapeNoticeClock, setScrapeNoticeClock] = useState(Date.now);
  const [dismissedScrapeRunId, setDismissedScrapeRunId] = useState('');
  const [scrapeNoticeHiddenBefore, setScrapeNoticeHiddenBefore] = useState(0);
  const dismissCompletedScrape = () => {
    if (scrapeStatus?.state === 'complete') setDismissedScrapeRunId(String(scrapeStatus.runId || ''));
  };
  const closeScrapeDialog = () => { if (importBusy) return; dismissCompletedScrape(); setScrapingOpen(false); };
  useEscapeToClose('scrape-dialog-title', closeScrapeDialog, scrapingOpen && !importBusy && !clearPromptOpen);
  const [editingStories, setEditingStories] = useState(false);
  const editingStoriesRef = useRef(editingStories);
  editingStoriesRef.current = editingStories;
  const [headlineOnly, setHeadlineOnly] = useState(() => readStored('dnu-headline-only-v1', false) === true);
  const liveHeadlineOnlyRef = useRef(null);
  const [moveStoryId, setMoveStoryId] = useState('');
  const [dropTarget, setDropTarget] = useState('');
  const pointerDragRef = useRef(null);
  const pendingReadingPositionRef = useRef(null);
  const [addingArticles, setAddingArticles] = useState(false);
  const [updateSearchOpen, setUpdateSearchOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [sectionHeights, setSectionHeights] = useState({});
  const [updateSearchText, setUpdateSearchText] = useState('');
  const [activeSearchResult, setActiveSearchResult] = useState(0);
  const [excludedStoryIds, setExcludedStoryIds] = useState(() => {
    if (sharedEnabled) return new Set();
    const saved = readStored('dnu-excluded-story-ids-v1', []);
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  });
  const [managerTab, setManagerTab] = useState('Scope');
  const [siteConfig, setSiteConfig] = useState(() => {
    const stored = sharedEnabled ? { ...publishedSiteConfig, darkMode: readStored('dnu-site-settings-v1', publishedSiteConfig)?.darkMode === true }
      : readStored('dnu-site-settings-v1', publishedSiteConfig, 'signal-site-settings-v1');
    const shouldIncrease = !readStored('dnu-font-increase-v1', false, 'signal-font-increase-v1') && stored.fontSize === 14;
    localStorage.setItem('dnu-font-increase-v1', JSON.stringify(true));
    return normalizeSiteConfig({ ...stored, fontSize: shouldIncrease ? 18 : stored.fontSize }, preparedUpdate.articles);
  });
  const isEditor = Boolean(editorUser && sharedReady);
  const editorReadyRef = useRef(isEditor);
  editorReadyRef.current = isEditor;
  const isOwner = isEditor && editorUser.editorProfile?.role === 'owner';
  const archiveEditable = Boolean(activeArchive && !activeArchive.locked && isOwner);
  const liveArchive = !activeArchive && archives.find(item => item.locked && item.source_compiled_at && Date.parse(item.source_compiled_at) === Date.parse(compiledAt));
  const canEditEdition = isEditor && (!activeArchive ? !liveArchive : archiveEditable);
  const currentDateKey = activeArchive?.edition_date || editionDateKey(compiledAt);
  const archiveDates = archives.filter(item => isEditor || item.locked).map(item => item.edition_date);
  const publicEditionVisible = !sharedEnabled || isEditor || Boolean(activeArchive?.locked && archiveDates.includes(activeArchive.edition_date));
  useEffect(() => {
    if (!sharedClient) return;
    const refresh = () => listArchives().then(items => { setArchives(items); setArchivesLoaded(true); }).catch(error => { setArchivesLoaded(true); setSharedError(`The archive is unavailable: ${error.message}`); });
    refresh();
    const timer = setInterval(refresh, 20_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!sharedEnabled || isEditor || !sharedReady || !archivesLoaded || (activeArchive?.locked && archiveDates.includes(activeArchive.edition_date))) return;
    const latest = archiveDates[0];
    if (!latest || publicArchiveRequestRef.current === latest) return;
    publicArchiveRequestRef.current = latest;
    showArchive(latest, true);
  }, [isEditor, sharedReady, archivesLoaded, archiveDates[0], activeArchive?.locked]);
  useEffect(() => {
    if (!isEditor || !publicArchiveRequestRef.current) return;
    publicArchiveRequestRef.current = '';
    if (archiveActiveRef.current) showArchive('');
  }, [isEditor]);
  useEffect(() => {
    if (!isEditor || !sharedClient) { setSelectedMailRecipients(null); return; }
    let active = true;
    loadSelectedRecipients(sharedClient).then(recipients => { if (active) setSelectedMailRecipients(recipients); })
      .catch(error => { if (active) setToast(`Could not load Contacts: ${error.message}`); });
    return () => { active = false; };
  }, [isEditor, editorUser?.id]);
  const contributor = contributorFromUser(editorUser);
  const [personalAppearanceState, setPersonalAppearanceState] = useState({ userId: '', value: {} });
  const personalAppearance = isEditor && personalAppearanceState.userId === editorUser?.id ? personalAppearanceState.value : {};
  const viewConfig = useMemo(() => withPersonalAppearance({ ...siteConfig, fontSize: 16 }, personalAppearance), [siteConfig, personalAppearanceState, isEditor]);
  useEffect(() => {
    if (!isEditor || !editorUser?.id) return;
    const remote = normalizePersonalAppearance(editorUser.user_metadata?.dnuAppearance);
    const local = normalizePersonalAppearance(readStored(`dnu-appearance-${editorUser.id}-v1`, {}));
    setPersonalAppearanceState({ userId: editorUser.id, value: Object.keys(remote).length ? remote : local });
  }, [isEditor, editorUser?.id]);
  useEffect(() => {
    if (!isEditor || personalAppearanceState.userId !== editorUser?.id) return;
    const value = normalizePersonalAppearance(personalAppearanceState.value);
    localStorage.setItem(`dnu-appearance-${editorUser.id}-v1`, JSON.stringify(value));
    if (JSON.stringify(value) === JSON.stringify(normalizePersonalAppearance(editorUser.user_metadata?.dnuAppearance))) return;
    const timer = setTimeout(async () => {
      const { error } = await sharedClient.auth.updateUser({ data: { dnuAppearance: value } });
      if (error) setToast(`Appearance could not be saved to your account: ${error.message}`);
    }, 900);
    return () => clearTimeout(timer);
  }, [personalAppearanceState, isEditor, editorUser?.id]);
  const changePersonalAppearance = patch => setPersonalAppearanceState(current => ({
    userId: editorUser.id,
    value: { ...current.value, ...patch,
      ...(patch.theme ? { theme: { ...current.value.theme, ...patch.theme } } : {}),
      ...(patch.darkTheme ? { darkTheme: { ...current.value.darkTheme, ...patch.darkTheme } } : {}) }
  }));
  const resetPersonalAppearance = () => setPersonalAppearanceState({ userId: editorUser.id, value: {} });

  useEffect(() => { fetch(apiUrl('/api/config')).then(r => { if (!r.ok) throw new Error('API unavailable'); return r.json(); }).then(setConfig).catch(() => setConfig({ sources: preparedSources, firecrawlConfigured: false })); }, []);

  useEffect(() => {
    if (!isEditor) { setScrapeStatus(null); return; }
    let active = true;
    const refresh = async () => {
      try {
        let result;
        if (githubCollectionMode) result = await githubCollectionStatus();
        else {
          const response = await fetch(apiUrl('/api/collection'), { cache: 'no-store' });
          if (!response.ok) return;
          result = await response.json();
        }
        if (active) { setScrapeStatus(result); setScrapeNoticeClock(Date.now()); }
      } catch { /* The separate collection server may not be deployed yet. */ }
    };
    refresh();
    const timer = setInterval(refresh, githubCollectionMode ? 120_000 : 5000);
    return () => { active = false; clearInterval(timer); };
  }, [isEditor]);

  useEffect(() => {
    if (scrapeStatus?.state !== 'complete') return;
    const completedAt = Date.parse(scrapeStatus.updatedAt || scrapeStatus.checkedAt || '');
    if (!Number.isFinite(completedAt)) return;
    const remaining = completedAt + completedNoticeMs - scrapeNoticeClock;
    if (remaining <= 0) return;
    const timer = setTimeout(() => setScrapeNoticeClock(Date.now()), remaining + 10);
    return () => clearTimeout(timer);
  }, [scrapeStatus?.state, scrapeStatus?.updatedAt, scrapeStatus?.checkedAt, scrapeNoticeClock]);

  useEffect(() => {
    if (!sharedClient) return;
    if (!editorUser) { setSharedReady(true); return; }
    let cancelled = false;
    const refresh = async () => {
      try {
        const record = await loadSharedEdition();
        if (cancelled) return;
        const edition = record.edition?.articles ? record.edition : preparedUpdate;
        const settings = record.settings?.sections ? record.settings : publishedSiteConfig;
        const excluded = new Set(Array.isArray(record.excluded_story_ids) ? record.excluded_story_ids : []);
        const date = record.edition?.articles ? record.compiled_at : edition.checkedAt;
        const normalized = normalizeSiteConfig({ ...settings, darkMode: readStored('dnu-site-settings-v1', publishedSiteConfig)?.darkMode === true }, edition.articles);
        sharedRevisionRef.current = Number(record.revision);
        savedPayloadRef.current = JSON.stringify(sharedPayload(edition, normalized, excluded, date));
        if (archiveActiveRef.current) return;
        setDaily(edition);
        setSiteConfig(normalized);
        setExcludedStoryIds(excluded);
        setCompiledAt(date);
        setImportedMode(edition.importedFromSpreadsheet === true);
        setStaticPreview(true);
        setSharedError('');
        setSharedReady(true);
      } catch (failure) {
        if (cancelled) return;
        setSharedReady(false);
        setSharedError(`The shared update is unavailable: ${failure.message}`);
        setDaily(null);
        setStaticPreview(true);
      }
    };
    refresh();
    return () => { cancelled = true; };
  }, [editorUser?.id]);

  useEffect(() => {
    if (!sharedClient) return;
    let active = true;
    const refreshEditor = async user => {
      if (!user) { if (active) setEditorUser(null); return; }
      try {
        const profile = await loadEditorProfile(user);
        if (active) setEditorUser(profile ? { ...user, editorProfile: profile } : null);
      } catch { if (active) setEditorUser(null); }
    };
    sharedClient.auth.getUser().then(({ data, error }) => { if (!error) refreshEditor(data.user); });
    const { data } = sharedClient.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      setTimeout(() => refreshEditor(session?.user), 0);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (sharedEnabled) return;
    const refresh = () => {
      if (importedModeRef.current) return;
      fetch(apiUrl('/api/daily-update')).then(r => { if (!r.ok) throw new Error('API unavailable'); return r.json(); }).then(data => { if (importedModeRef.current) return; setDaily(data); setCompiledAt(data.checkedAt || new Date().toISOString()); setStaticPreview(false); }).catch(() => { if (importedModeRef.current) return; setDaily(preparedUpdate); setCompiledAt(preparedUpdate.checkedAt || new Date().toISOString()); setStaticPreview(true); });
    };
    refresh();
    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { localStorage.setItem('dnu-site-settings-v1', JSON.stringify(siteConfig)); document.title = `${siteConfig.brandName || 'SITROOM'} / ${siteConfig.updateTitle || 'DAILY NEWS UPDATE'}`; }, [siteConfig]);
  useEffect(() => {
    if (sharedEnabled) return;
    if (!daily) return;
    const editionId = JSON.stringify([daily.windowStart, daily.windowEnd, daily.checkedAt]);
    if (localStorage.getItem('dnu-current-edition-v1') === editionId) return;
    if (daily.importedFromSpreadsheet || restoringImportRef.current) {
      restoringImportRef.current = false;
      localStorage.setItem('dnu-current-edition-v1', editionId);
      return;
    }
    localStorage.setItem('dnu-current-edition-v1', editionId);
  }, [daily?.windowStart, daily?.windowEnd, daily?.checkedAt]);
  useEffect(() => { if (!sharedEnabled) localStorage.setItem('dnu-excluded-story-ids-v1', JSON.stringify([...excludedStoryIds])); }, [excludedStoryIds]);
  useEffect(() => { if (!sharedEnabled && importedModeRef.current && daily?.importedFromSpreadsheet) localStorage.setItem(importedUpdateKey, JSON.stringify(daily)); }, [daily]);
  useEffect(() => { localStorage.setItem('dnu-headline-only-v1', JSON.stringify(headlineOnly)); }, [headlineOnly]);
  useEffect(() => {
    if (!isEditor || editingStories || !daily || archiveActiveRef.current) return;
    let cancelled = false;
    const refresh = async () => {
      if (!mayApplyRemoteEdition({ editing: editingStoriesRef.current, saving: savingRef.current,
        pendingBodies: pendingBodiesRef.current,
        localPayload: JSON.stringify(sharedPayload(daily, siteConfig, excludedStoryIds, compiledAt)),
        savedPayload: savedPayloadRef.current })) return;
      try {
        const record = await loadSharedEdition();
        if (cancelled || !mayApplyRemoteEdition({ editing: editingStoriesRef.current, saving: savingRef.current,
          pendingBodies: pendingBodiesRef.current,
          localPayload: JSON.stringify(sharedPayload(daily, siteConfig, excludedStoryIds, compiledAt)),
          savedPayload: savedPayloadRef.current }) || Number(record.revision) <= sharedRevisionRef.current) return;
        const edition = record.edition?.articles ? record.edition : preparedUpdate;
        const settings = record.settings?.sections ? record.settings : publishedSiteConfig;
        const excluded = new Set(Array.isArray(record.excluded_story_ids) ? record.excluded_story_ids : []);
        const date = record.edition?.articles ? record.compiled_at : edition.checkedAt;
        const normalized = normalizeSiteConfig({ ...settings, darkMode: siteConfig.darkMode }, edition.articles);
        sharedRevisionRef.current = Number(record.revision);
        savedPayloadRef.current = JSON.stringify(sharedPayload(edition, normalized, excluded, date));
        setDaily(edition);
        setSiteConfig(normalized);
        setExcludedStoryIds(excluded);
        setCompiledAt(date);
        setImportedMode(edition.importedFromSpreadsheet === true);
        setSaveStatus('Updated from another editor');
      } catch { /* The current edition remains available during a brief network outage. */ }
    };
    const timer = setInterval(refresh, 20_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [isEditor, editingStories, daily, siteConfig, excludedStoryIds, compiledAt]);
  useEffect(() => {
    if (!sharedClient || !editorUser || !sharedReady || !daily || editingStories || archiveActiveRef.current) return;
    const payload = sharedPayload(daily, siteConfig, excludedStoryIds, compiledAt);
    const fingerprint = JSON.stringify(payload);
    if (fingerprint === savedPayloadRef.current && !pendingBodiesRef.current) return;
    const timer = setTimeout(async () => {
      if (savingRef.current) { syncAgainRef.current = true; return; }
      savingRef.current = true;
      setSaveStatus('Saving…');
      const pending = pendingBodiesRef.current;
      const notice = pendingPublishNoticeRef.current;
      try {
        const bodies = [...(pending?.bodies || [])];
        const bodyUrls = new Set(bodies.map(item => item.url));
        for (const item of siteConfig.customArticles || []) {
          if (bodyUrls.has(item.url)) continue;
          const stored = await getStoredArticleBody(item.url);
          if (stored?.body) bodies.push({ url: item.url, ...stored });
        }
        const revision = await publishSharedEdition(sharedRevisionRef.current, payload,
          pending || bodies.length ? { replace: pending?.replace === true, bodies } : null);
        sharedRevisionRef.current = revision;
        savedPayloadRef.current = fingerprint;
        if (pendingBodiesRef.current === pending) pendingBodiesRef.current = null;
        setSaveStatus('Saved for everyone');
        if (notice && pendingPublishNoticeRef.current === notice) {
          setToast(notice);
          pendingPublishNoticeRef.current = null;
        }
      } catch (failure) {
        setSaveStatus(`Not published: ${failure.message}`);
        if (notice && pendingPublishNoticeRef.current === notice) setToast(`Not published: ${failure.message}`);
      }
      finally {
        savingRef.current = false;
        if (syncAgainRef.current) { syncAgainRef.current = false; setSyncTick(value => value + 1); }
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [editorUser, sharedReady, daily, siteConfig, excludedStoryIds, compiledAt, editingStories, syncTick]);
  useLayoutEffect(() => {
    const position = pendingReadingPositionRef.current;
    if (!position) return;
    pendingReadingPositionRef.current = null;
    const scroller = document.querySelector('.daily-scroll');
    const anchor = [...(scroller?.querySelectorAll('.daily-story') || [])].find(story => story.dataset.storyId === position.storyId);
    if (anchor) {
      const shift = anchor.getBoundingClientRect().top - position.anchorTop;
      if (position.pageScroll) window.scrollBy(0, shift);
      else scroller.scrollTop += shift;
    } else if (position.pageScroll) window.scrollTo(0, position.scrollTop);
    else if (scroller) scroller.scrollTop = position.scrollTop;
  }, [editingStories, headlineOnly]);
  const configuredSources = useMemo(() => displaySources(config?.sources ?? [], { ...siteConfig, hiddenSourceIds: [] }), [config, siteConfig]);
  const sources = useMemo(() => displaySources(config?.sources ?? [], siteConfig), [config, siteConfig]);
  useEffect(() => {
    let active = true;
    const measure = () => {
      if (!active) return;
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      context.font = `700 13px "${viewConfig.darkMode ? viewConfig.darkTheme.font : viewConfig.theme.font}", Arial, sans-serif`;
      const longest = Math.max(0, ...sources.map(source => context.measureText(source.name).width));
      setSourceDrawerWidth(Math.ceil(longest) + 34);
    };
    measure();
    document.fonts?.ready.then(measure);
    return () => { active = false; };
  }, [sources, viewConfig.darkMode, viewConfig.theme.font, viewConfig.darkTheme.font]);
  const websiteSource = sources.find(x => x.id === websiteSourceId);
  const groups = ['All sources', ...new Set(sources.map(x => x.group))];
  const visibleSources = useMemo(() => sources.filter(x => (group === 'All sources' || x.group === group) && `${x.name} ${x.group} ${x.url}`.toLowerCase().includes(search.toLowerCase())), [sources, group, search]);
  const displayedArticles = useMemo(() => displaySiteContent(daily?.articles ?? [], siteConfig, excludedStoryIds, daily?.importedFromSpreadsheet === true), [daily, siteConfig, excludedStoryIds]);
  const storyToMove = displayedArticles.find(item => item.id === moveStoryId);
  const selectedArticles = useMemo(() => displayedArticles.filter(item => !excludedStoryIds.has(item.id)), [displayedArticles, excludedStoryIds]);
  const coveredCountries = useMemo(() => countCoveredCountries(selectedArticles), [selectedArticles]);
  const readingArticles = editingStories ? displayedArticles : selectedArticles;
  const duplicateMatches = useMemo(() => isEditor ? duplicateGroups(selectedArticles) : new Map(), [selectedArticles, isEditor]);
  const updateSearchQuery = updateSearchText.trim().toLocaleLowerCase();
  const updateSearchResults = useMemo(() => updateSearchQuery ? readingArticles.filter(item => {
    const story = reportStoryText(item);
    return [item.section, item.subsection, item.country, reportHeadingLabel(item.subsection), reportHeadingLabel(item.country), story.headline, ...(headlineOnly && !editingStories ? [] : [story.summary]), item.sourceName, reportShortDateLabel(item.publishedAt), reportNumericDateLabel(item.publishedAt)]
      .some(value => String(value || '').toLocaleLowerCase().includes(updateSearchQuery));
  }) : [], [readingArticles, updateSearchQuery, headlineOnly, editingStories]);
  const updateSearchIds = useMemo(() => new Set(updateSearchResults.map(item => item.id)), [updateSearchResults]);
  useEffect(() => { setActiveSearchResult(0); }, [updateSearchQuery]);
  useEffect(() => {
    if (!updateSearchOpen || !updateSearchResults.length) return;
    const item = updateSearchResults[Math.min(activeSearchResult, updateSearchResults.length - 1)];
    const target = [...document.querySelectorAll('.daily-scroll .daily-story')].find(node => node.dataset.storyId === item.id);
    if (!target) return;
    scrollReportTo(target, 20);
  }, [updateSearchOpen, updateSearchResults, activeSearchResult]);
  const reportWindow = useMemo(() => {
    if (!daily) return null;
    const times = selectedArticles.map(item => Date.parse(item.publishedAt)).filter(Number.isFinite);
    return { ...daily, windowStart: new Date(Math.min(Date.parse(daily.windowStart), ...times)).toISOString(), windowEnd: new Date(Math.max(Date.parse(daily.windowEnd), ...times)).toISOString() };
  }, [daily, selectedArticles]);
  const coverageDetails = `${selectedArticles.length} ${selectedArticles.length === 1 ? 'story' : 'stories'} included · ${coveredCountries} ${coveredCountries === 1 ? 'country' : 'countries'} represented${reportWindow?.windowStart && reportWindow?.windowEnd ? ` · Coverage period: ${dateLabel(reportWindow.windowStart)} – ${dateLabel(reportWindow.windowEnd)}` : ''}.`;
  const coverageDescription = !daily ? '' : daily.emptyPrepared
    ? selectedArticles.length ? sharedEnabled ? 'This update contains stories added by the editor.' : 'This update contains stories added in this browser; the published edition is empty.' : ''
    : daily.importedFromSpreadsheet
    ? `Imported from ${daily.importedFileName || 'a spreadsheet'}${sharedEnabled ? ' for the shared update.' : ' in this browser. The public edition has not changed.'}`
    : siteConfig.coverageText || (reportWindow?.windowStart
    ? `Original snapshot prepared ${dateLabel(daily.checkedAt)} from selected article pages.${selectedArticles.some(item => item.id.startsWith('manual-')) ? ' Includes articles added in this browser.' : ''}${selectedArticles.some(item => item.timeSource === 'inferred' || item.timeSource === 'current') ? ' Some added articles have inferred dates or were stamped when added.' : ''} The original snapshot does not refresh automatically.`
    : `Prepared ${dateLabel(daily?.checkedAt)} from selected reporting in the preceding ${daily?.windowHours || 48} hours.`);
  const coverageNote = daily ? `${coverageDescription ? `${coverageDescription.trim()} ` : ''}${coverageDetails}` : '';
  const activeTheme = viewConfig.darkMode ? viewConfig.darkTheme : viewConfig.theme;
  const themeStyle = {
    '--site-primary': activeTheme.primary, '--site-accent': activeTheme.accent,
    '--site-bg': activeTheme.background, '--site-surface': activeTheme.surface,
    '--site-text': activeTheme.text, '--site-section': activeTheme.section, '--site-link': activeTheme.link || activeTheme.section,
    '--site-font': activeTheme.font === 'Georgia' ? 'Georgia, serif' : `'${activeTheme.font}', Arial, sans-serif`,
    '--site-body-size': '18px',
    '--story-reading-size': `${viewConfig.fontSize}px`,
    '--country-heading-size': `${viewConfig.countryHeadingSize ?? 18}px`,
    '--story-line-height': viewConfig.storyLineHeight ?? 1.1,
    '--story-spacing': `${viewConfig.storySpacing ?? 6}px`,
    '--section-spacing': `${viewConfig.sectionSpacing ?? 18}px`,
    '--section-heading-size': `${viewConfig.sectionHeadingSize}px`,
    '--update-width': `${viewConfig.updateWidth}px`,
    ...(activeTheme.headerTop ? { '--header-top-color': activeTheme.headerTop } : {}),
    ...(activeTheme.countryHighlight ? { '--country-highlight-background': activeTheme.countryHighlight } : {})
  };
  const dailySections = useMemo(() => {
    const sections = new Map();
    for (const item of readingArticles) {
      const sectionId = item.sectionId || item.section;
      if (!sections.has(sectionId)) sections.set(sectionId, new Map());
      const subsections = sections.get(sectionId);
      const label = item.subsection || '';
      if (!subsections.has(label)) subsections.set(label, []);
      subsections.get(label).push(item);
    }
    const sectionOrder = new Map(siteConfig.sections.map((section, index) => [section.id, index]));
    const extraRegionalHeadings = leadRegionalHeadings(readingArticles, siteConfig.leadOrigins);
    return [...sections].sort(([a], [b]) => (sectionOrder.get(a) ?? 999) - (sectionOrder.get(b) ?? 999)).map(([sectionId, subsections]) => ({
      sectionId,
      section: siteConfig.sections.find(item => item.id === sectionId)?.name || sectionId,
      subsections: orderedSubsections(siteConfig.sections.find(item => item.id === sectionId), subsections.keys(), extraRegionalHeadings).map(label => [label, subsections.get(label)])
    }));
  }, [readingArticles, siteConfig.sections, siteConfig.leadOrigins]);
  const readingColumnCount = Math.max(1, Math.min(4, Math.round(Number(viewConfig.columnCount) || 3)));
  const sectionColumns = useMemo(() => assignSectionsToColumns(dailySections, sectionHeights, readingColumnCount), [dailySections, sectionHeights, readingColumnCount]);
  useLayoutEffect(() => {
    const nodes = [...document.querySelectorAll('.daily-scroll .daily-section')];
    if (!nodes.length) return;
    const update = () => {
      const next = Object.fromEntries(nodes.filter(node => node.isConnected).map(node => [node.dataset.sectionId, node.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(node).marginBottom || 0)]));
      setSectionHeights(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    nodes.forEach(node => observer?.observe(node));
    window.addEventListener('resize', update);
    update();
    return () => { observer?.disconnect(); window.removeEventListener('resize', update); };
  }, [dailySections, sectionColumns, headlineOnly, editingStories, websiteSourceId]);
  async function importSpreadsheet(result, fileName) {
    const importedAt = keepPlannedEditionDate(compiledAt);
    const currentArticles = [...(daily?.articles || []), ...(siteConfig.customArticles || [])];
    const existingKeys = new Set(currentArticles.map(article => canonicalArticleUrl(article.url)));
    const newArticles = result.articles.filter(article => !existingKeys.has(canonicalArticleUrl(article.url)))
      .map(article => ({ ...article, addedBy: contributor }));
    const mergedArticles = mergeImportedArticles(daily?.articles || [], newArticles);
    const leadSelection = ensureRequiredLeads(mergedArticles, siteConfig.leadOrigins);
    const addedCount = mergedArticles.length - (daily?.articles?.length || 0);
    const dates = mergedArticles.map(article => Date.parse(article.publishedAt)).filter(Number.isFinite);
    const priorStart = Date.parse(daily?.windowStart);
    const priorEnd = Date.parse(daily?.windowEnd);
    const windowStart = new Date(Math.min(...dates, ...(Number.isFinite(priorStart) ? [priorStart] : []))).toISOString();
    const windowEnd = new Date(Math.max(...dates, ...(Number.isFinite(priorEnd) ? [priorEnd] : []))).toISOString();
    const update = {
      ...(daily || {}), title: 'DAILY NEWS UPDATE', checkedAt: importedAt, importedFromSpreadsheet: true, publicationMode: 'manual',
      importedFileName: fileName.slice(0, 180),
      windowStart, windowEnd,
      windowHours: (Date.parse(windowEnd) - Date.parse(windowStart)) / 3_600_000,
      articles: leadSelection.articles, sourceOutcomes: daily?.sourceOutcomes || []
    };
    await storeArticleBodies(result.bodies);
    if (sharedEnabled) {
      const prior = pendingBodiesRef.current?.bodies || [];
      pendingBodiesRef.current = { replace: false, bodies: [...new Map([...prior, ...result.bodies].map(body => [body.url, body])).values()] };
    }
    else {
      if (!importedModeRef.current) localStorage.setItem(importBackupKey, JSON.stringify({ siteConfig, excludedStoryIds: [...excludedStoryIds], compiledAt }));
      localStorage.setItem(importedUpdateKey, JSON.stringify(update));
    }
    importedModeRef.current = true;
    setImportedMode(true);
    setSiteConfig(current => {
      let next = extendSiteConfigForImportedPlacements(current, newArticles);
      for (const decision of result.reviewDecisions || []) {
        next = recordEditorialDecision(next, decision.article, decision.action, decision.placement);
      }
      return { ...next, showUpdate: true, leadOrigins: { ...next.leadOrigins, ...leadSelection.leadOrigins } };
    });
    setEditingStories(false);
    setDaily(update);
    setCompiledAt(importedAt);
    setScrapingOpen(false);
    const importedMessage = `Imported ${result.articles.length} stories from ${fileName}: ${addedCount} added, ${result.articles.length - addedCount} already present${result.skipped.length ? `; ${result.skipped.length} skipped` : ''}. Earlier stories remain in the update.`;
    if (sharedEnabled) {
      pendingPublishNoticeRef.current = `${importedMessage} Saved for everyone.`;
      setSaveStatus('Saving…');
      setToast(`${importedMessage} Publishing for everyone…`);
    } else setToast(importedMessage);
  }

  async function restorePublishedUpdate() {
    const backup = readStored(importBackupKey, null);
    let update = preparedUpdate, fromServer = false;
    try {
      const response = await fetch(apiUrl('/api/daily-update'));
      if (response.ok) { update = await response.json(); fromServer = true; }
    } catch { /* GitHub Pages uses the bundled update. */ }
    restoringImportRef.current = true;
    importedModeRef.current = false;
    localStorage.removeItem(importedUpdateKey);
    localStorage.removeItem(importBackupKey);
    if (backup?.siteConfig) setSiteConfig(normalizeSiteConfig(backup.siteConfig, update.articles));
    if (backup?.excludedStoryIds) setExcludedStoryIds(new Set(backup.excludedStoryIds));
    setImportedMode(false);
    setDaily(update);
    setCompiledAt(backup?.compiledAt || update.checkedAt || new Date().toISOString());
    setStaticPreview(!fromServer);
    setScrapingOpen(false);
    setToast('Published update restored.');
  }

  async function refreshArchives() { setArchives(await listArchives()); }
  async function showArchive(date, publicDefault = false) {
    if (!date) {
      let live = liveBackupRef.current;
      if (sharedClient) {
        try {
          const record = await loadSharedEdition();
          const edition = record.edition?.articles ? record.edition : preparedUpdate;
          const settings = record.settings?.sections ? record.settings : publishedSiteConfig;
          const excluded = new Set(Array.isArray(record.excluded_story_ids) ? record.excluded_story_ids : []);
          const compiledAt = record.edition?.articles ? record.compiled_at : edition.checkedAt;
          const siteConfig = normalizeSiteConfig({ ...settings, darkMode: readStored('dnu-site-settings-v1', publishedSiteConfig)?.darkMode === true }, edition.articles);
          sharedRevisionRef.current = Number(record.revision);
          savedPayloadRef.current = JSON.stringify(sharedPayload(edition, siteConfig, excluded, compiledAt));
          live = { daily: edition, siteConfig, excludedStoryIds: excluded, compiledAt };
        } catch (error) { setToast(`Could not open working edition: ${error.message}`); return; }
      }
      archiveActiveRef.current = false;
      setActiveArchive(null);
      if (liveHeadlineOnlyRef.current !== null) {
        setHeadlineOnly(liveHeadlineOnlyRef.current);
        liveHeadlineOnlyRef.current = null;
      }
      if (live) {
        setDaily(live.daily); setSiteConfig(live.siteConfig);
        setExcludedStoryIds(live.excludedStoryIds); setCompiledAt(live.compiledAt);
      }
      liveBackupRef.current = null;
      return;
    }
    try {
      const record = await loadArchive(date);
      if (publicDefault && editorReadyRef.current) return;
      if (!Array.isArray(record.snapshot?.edition?.articles)) throw new Error('The saved edition is incomplete.');
      if (!liveBackupRef.current) {
        liveBackupRef.current = { daily, siteConfig, excludedStoryIds, compiledAt };
        liveHeadlineOnlyRef.current = headlineOnly;
      }
      archiveActiveRef.current = true;
      setActiveArchive(record);
      setHeadlineOnly(record.snapshot.headline_only === true);
      setDaily(record.snapshot.edition);
      setSiteConfig(normalizeSiteConfig({ ...record.snapshot.settings, darkMode: siteConfig.darkMode }, record.snapshot.edition.articles || []));
      setExcludedStoryIds(new Set(record.snapshot.excluded_story_ids || []));
      setCompiledAt(record.snapshot.compiled_at);
      setEditingStories(false); setManaging(false); setScrapingOpen(false); setAddingArticles(false); setCalendarOpen(false);
      if (isEditor) setToast(record.locked ? 'Archived edition · read only' : 'Unlocked archive · owner can edit');
      setSharedError('');
    } catch (error) { setSharedError(`Could not open archive: ${error.message}`); if (isEditor) setToast(`Could not open archive: ${error.message}`); }
  }
  async function saveAndArchive() {
    if (!canEditEdition || archiveBusy || !daily || !currentDateKey) return false;
    setArchiveBusy(true);
    try {
      if (!activeArchive && savingRef.current) throw new Error('Wait for the current edition to finish saving.');
      const payload = sharedPayload(daily, siteConfig, excludedStoryIds, activeArchive?.snapshot.compiled_at || compiledAt);
      const snapshot = archiveSnapshotFromPayload(payload, headlineOnly);
      const liveBackup = liveBackupRef.current;
      if (activeArchive && liveBackup && Date.parse(activeArchive.source_compiled_at) === Date.parse(liveBackup.compiledAt)) {
        const revision = await publishSharedEdition(sharedRevisionRef.current, payload, pendingBodiesRef.current);
        sharedRevisionRef.current = revision;
        savedPayloadRef.current = JSON.stringify(payload);
        pendingBodiesRef.current = null;
        liveBackupRef.current = { daily, siteConfig, excludedStoryIds, compiledAt: snapshot.compiled_at };
      }
      const unlockedLiveArchive = !activeArchive && archives.find(item => item.edition_date === currentDateKey && !item.locked);
      const revision = await saveArchive(currentDateKey, snapshot, activeArchive?.revision ?? unlockedLiveArchive?.revision ?? null);
      await refreshArchives();
      if (activeArchive) { setActiveArchive(current => ({ ...current, locked: true, revision, snapshot })); setCompiledAt(snapshot.compiled_at); }
      else {
        try { await startNewWorkingEdition(); }
        catch (error) { await showArchive(currentDateKey); setToast(`Edition archived, but the next edition could not start: ${error.message}`); return true; }
      }
      setEditingStories(false);
      setToast(activeArchive ? 'Edition saved and archived · read only' : 'Edition archived. A new working edition is ready.');
      return true;
    } catch (error) { setToast(`Archive not saved: ${error.message}`); return false; }
    finally { setArchiveBusy(false); }
  }
  async function unlockPreviousEdition(date) {
    if (!isOwner) return;
    try { await unlockArchive(date); await refreshArchives(); await showArchive(date); }
    catch (error) { setToast(`Could not unlock edition: ${error.message}`); }
  }
  async function deletePreviousEdition(date) {
    if (!isOwner || !window.confirm(`Permanently delete the archived edition for ${date}?`)) return;
    try {
      await deleteArchive(date);
      if (activeArchive?.edition_date === date) await showArchive('');
      await refreshArchives();
      setToast('Archived edition deleted.');
    } catch (error) { setToast(`Could not delete edition: ${error.message}`); }
  }
  const archiveIndex = archiveDates.indexOf(currentDateKey);
  const previousDate = archiveDates.find(date => date < currentDateKey);
  const nextDate = activeArchive ? (archiveIndex > 0 ? archiveDates[archiveIndex - 1] : '') : '';
  const goNextEdition = () => nextDate ? showArchive(nextDate) : isEditor ? showArchive('') : undefined;

  async function startNewWorkingEdition() {
    if (!isEditor || !sharedClient) return;
    const record = await loadSharedEdition();
    const savedArchives = await listArchives();
    let update = record.edition;
    let settings = record.settings;
    let excluded = new Set(record.excluded_story_ids || []);
    let date = record.compiled_at;
    let revision = Number(record.revision);
    const locked = savedArchives.some(item => item.locked && item.source_compiled_at && Date.parse(item.source_compiled_at) === Date.parse(date));
    if (locked) {
      date = nextWorkingEditionTimestamp(date);
      update = emptyEdition(update, date);
      settings = { ...settings, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {} };
      excluded = new Set();
      revision = await publishSharedEdition(revision, sharedPayload(update, settings, excluded, date));
    }
    const normalized = normalizeSiteConfig({ ...settings, darkMode: siteConfig.darkMode }, update.articles || []);
    sharedRevisionRef.current = revision;
    savedPayloadRef.current = JSON.stringify(sharedPayload(update, normalized, excluded, date));
    pendingBodiesRef.current = null;
    archiveActiveRef.current = false;
    liveBackupRef.current = null;
    setActiveArchive(null);
    if (liveHeadlineOnlyRef.current !== null) {
      setHeadlineOnly(liveHeadlineOnlyRef.current);
      liveHeadlineOnlyRef.current = null;
    }
    setDaily(update); setSiteConfig(normalized); setExcludedStoryIds(excluded); setCompiledAt(date);
    setEditingStories(false); setManaging(false); setCalendarOpen(false);
    setArchives(savedArchives);
    setToast(locked ? 'New working edition ready.' : 'Working edition opened.');
  }

  function clearCurrentUpdate() {
    if (activeArchive?.locked) return;
    if (activeArchive) {
      pendingBodiesRef.current = null;
      importedModeRef.current = false;
      setImportedMode(false);
      setSiteConfig(current => ({ ...current, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {} }));
      setExcludedStoryIds(new Set());
      setEditingStories(false);
      setDaily(current => emptyEdition(current, compiledAt));
      setScrapingOpen(false);
      setToast('Stories cleared from this unlocked edition. Save and archive to keep the change.');
      return;
    }
    if (sharedEnabled) {
      const clearedAt = liveArchive ? nextWorkingEditionTimestamp(compiledAt) : keepPlannedEditionDate(compiledAt);
      pendingBodiesRef.current = null;
      pendingPublishNoticeRef.current = 'All stories cleared. Saved for everyone.';
      setSaveStatus('Saving…');
      setToast('Clearing stories. Publishing for everyone…');
      importedModeRef.current = false;
      setImportedMode(false);
      setSiteConfig(current => ({ ...current, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {} }));
      setExcludedStoryIds(new Set());
      setEditingStories(false);
      setDaily(current => emptyEdition(current || preparedUpdate, clearedAt));
      setCompiledAt(clearedAt);
      setDismissedScrapeRunId(String(scrapeStatus?.runId || ''));
      setScrapeNoticeHiddenBefore(Date.now());
      setScrapingOpen(false);
      return;
    }
    restoringImportRef.current = true;
    importedModeRef.current = false;
    localStorage.removeItem(importedUpdateKey);
    localStorage.removeItem(importBackupKey);
    setSiteConfig(current => ({ ...current, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {} }));
    setExcludedStoryIds(new Set());
    setImportedMode(false);
    setEditingStories(false);
    setDaily(preparedUpdate);
    setCompiledAt(preparedUpdate.checkedAt);
    setStaticPreview(true);
    setScrapingOpen(false);
    setDismissedScrapeRunId(String(scrapeStatus?.runId || ''));
    setScrapeNoticeHiddenBefore(Date.now());
    setToast('Update cleared. Its structure and article cache remain available.');
  }

  async function downloadManagedDocx() {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}daily-update-template.docx`);
      if (!response.ok) throw new Error('The Word template is unavailable.');
      const templateBytes = await response.arrayBuffer();
      const file = await createReportDocxFromTemplate(templateBytes, { title: siteConfig.updateTitle, windowStart: reportWindow?.windowStart, windowEnd: daily?.windowEnd, compiledAt, articles: selectedArticles, headlineOnly, publicationMode: daily?.publicationMode, sourceOutcomes: daily?.sourceOutcomes ?? [] });
      const url = URL.createObjectURL(new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      const a = document.createElement('a'); a.href = url; a.download = reportFilename(reportWindow); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) { setToast(error.message || 'Could not create the Word update.'); }
  }

  async function saveGmailRecipients(recipients) {
    if (!canEditEdition || activeArchive || !daily) throw new Error('This edition is archived and cannot be sent again.');
    if (savingRef.current || pendingBodiesRef.current ||
        JSON.stringify(sharedPayload(daily, siteConfig, excludedStoryIds, compiledAt)) !== savedPayloadRef.current) {
      throw new Error('Wait for “Saved for everyone” before changing recipients or sending.');
    }
    const saved = await saveSelectedRecipients(sharedClient, recipients);
    setSelectedMailRecipients(saved);
    return sharedRevisionRef.current;
  }

  async function sendPublishedGmail(recipients) {
    if (!isEditor || sendingGmail) throw new Error('Email delivery is already in progress.');
    setSendingGmail(true);
    try {
      const revision = await saveGmailRecipients(recipients);
      const { data, error } = await sharedClient.functions.invoke('send-dnu-email', {
        method: 'POST', body: { expectedRevision: revision, headlineOnly }
      });
      if (error || !data?.queued || !data.requestId) {
        let message = data?.error;
        try { message ||= (await error?.context?.json())?.error; } catch { /* A network error has no JSON body. */ }
        throw new Error(message || 'Could not queue the Gmail message. Check the email setup.');
      }
      setToast(`The published update is queued for Gmail delivery to ${recipients.length} recipient${recipients.length === 1 ? '' : 's'}.`);
      void waitForGmailDelivery(data.requestId).then(delivery => {
        if (delivery === 'sent') void refreshArchives().catch(() => {});
        setToast(delivery === 'sent' ? 'Gmail sent the published update to the saved recipients.'
          : delivery === 'failed' ? 'Gmail delivery failed. The message was not sent.'
          : 'Email was queued, but delivery could not be confirmed. Check the Gmail Sent folder.');
      }).catch(() => setToast('Email was queued, but delivery could not be confirmed. Check the Gmail Sent folder.'))
        .finally(() => setSendingGmail(false));
    } catch (failure) {
      setToast(failure.message || 'Could not send the update.');
      setSendingGmail(false);
      throw failure;
    }
  }

  async function exportSpreadsheet() {
    if (exportingSheet || !selectedArticles.length) return;
    setExportingSheet(true);
    setSpreadsheetResults(null);
    const rows = new Array(selectedArticles.length);
    const failures = [];
    let cursor = 0, completed = 0;
    setToast(`Collecting full articles: 0/${selectedArticles.length}`);
    const worker = async () => {
      while (cursor < selectedArticles.length) {
        const index = cursor++;
        const article = selectedArticles[index];
        try {
          const page = await loadFullArticle(article, { serverAvailable: !staticPreview,
            cacheOnly: sharedEnabled || importedMode || article.fromSpreadsheet,
            sharedLookup: sharedEnabled ? loadSharedBody : null });
          rows[index] = spreadsheetRow(article, page, siteConfig.leadOrigins);
        } catch (error) { failures.push(`${article.sourceName}: ${article.title} (${error.message})`); }
        completed++;
        setToast(`Collecting full articles: ${completed}/${selectedArticles.length}${failures.length ? ` · ${failures.length} unavailable` : ''}`);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(3, selectedArticles.length) }, worker));
      const successfulRows = rows.filter(Boolean);
      if (successfulRows.length) {
        const file = await createSpreadsheet(successfulRows);
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Daily news update - ${reportEndDateLabel(compiledAt)}.xlsx`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setSpreadsheetResults({ exported: successfulRows.length, attempted: selectedArticles.length, failures, downloaded: successfulRows.length > 0 });
      setToast('Spreadsheet export finished.');
    } catch (error) {
      setSpreadsheetResults({ exported: 0, attempted: selectedArticles.length, failures, downloaded: false, error: error.message || 'Could not create the spreadsheet.' });
      setToast('Could not create the spreadsheet.');
    }
    finally { setExportingSheet(false); }
  }

  const readStoryDrafts = () => Object.fromEntries([...document.querySelectorAll('.daily-scroll .daily-story[data-story-id]')].map(story => {
    const dateField = story.querySelector('[data-edit-field="publishedAt"]');
    return [story.dataset.storyId, {
      title: story.querySelector('[data-edit-field="title"]')?.innerText.trim() || '',
      summary: story.querySelector('[data-edit-field="summary"]')?.innerText.trim() || '',
      sourceName: story.querySelector('[data-edit-field="sourceName"]')?.innerText.trim() || '',
      publishedAt: parseEditedArticleDate(dateField?.innerText, dateField?.getAttribute('datetime'))
    }];
  }).filter(([id, draft]) => {
    const current = displayedArticles.find(item => item.id === id);
    return !current || draft.title !== reportStoryText(current, headlineOnly).headline ||
      draft.summary !== reportStoryText(current).summary || draft.sourceName !== current.sourceName ||
      Date.parse(draft.publishedAt) !== Date.parse(current.publishedAt);
  }));
  const validStoryDrafts = drafts => {
    if (Object.values(drafts).some(draft => !draft.title || !draft.sourceName)) {
      setToast('Each story needs a headline and agency before saving.');
      return false;
    }
    if (Object.values(drafts).some(draft => !draft.publishedAt)) {
      setToast('Enter each article date as 14 Oct 26 or 2026-10-14 before saving.');
      return false;
    }
    return true;
  };
  const applyStoryDrafts = (current, drafts) => ({
    ...current,
    articleEdits: Object.fromEntries([...Object.entries(current.articleEdits), ...Object.entries(drafts)
      .filter(([id]) => !(current.customArticles.some(item => item.id === id)))
      .map(([id, draft]) => [id, { ...(current.articleEdits[id] || {}), title: draft.title.trim(), summary: draft.summary.trim(), summaryEdited: true, sourceName: draft.sourceName.trim(), publishedAt: draft.publishedAt, editedBy: contributor, editedAt: new Date().toISOString() }])]),
    customArticles: current.customArticles.map(item => drafts[item.id] ? { ...item, title: drafts[item.id].title, summary: drafts[item.id].summary, sourceName: drafts[item.id].sourceName, publishedAt: drafts[item.id].publishedAt, editedBy: contributor, editedAt: new Date().toISOString() } : item)
  });
  const markStoryEdited = (config, id) => config.customArticles.some(item => item.id === id)
    ? { ...config, customArticles: config.customArticles.map(item => item.id === id ? { ...item, editedBy: contributor, editedAt: new Date().toISOString() } : item) }
    : { ...config, articleEdits: { ...config.articleEdits, [id]: { ...(config.articleEdits[id] || {}), editedBy: contributor, editedAt: new Date().toISOString() } } };
  const rememberReadingPosition = () => {
    const scroller = document.querySelector('.daily-scroll');
    if (!scroller) return;
    const pageScroll = getComputedStyle(scroller).overflowY === 'visible';
    const top = pageScroll ? (document.querySelector('.daily-heading')?.getBoundingClientRect().bottom || 0) : scroller.getBoundingClientRect().top;
    const bottom = pageScroll ? window.innerHeight : scroller.getBoundingClientRect().bottom;
    const anchor = [...scroller.querySelectorAll('.daily-story')].find(story => {
      const box = story.getBoundingClientRect();
      return box.bottom > top && box.top < bottom && (!editingStories || !excludedStoryIds.has(story.dataset.storyId));
    });
    pendingReadingPositionRef.current = { storyId: anchor?.dataset.storyId, anchorTop: anchor?.getBoundingClientRect().top, pageScroll, scrollTop: pageScroll ? window.scrollY : scroller.scrollTop };
  };
  const toggleStoryEditing = () => {
    if (!editingStories) {
      rememberReadingPosition();
      editingStoriesRef.current = true;
      setEditingStories(true);
      return;
    }
    const drafts = readStoryDrafts();
    if (!validStoryDrafts(drafts)) return;
    rememberReadingPosition();
    setSiteConfig(current => applyStoryDrafts(current, drafts));
    setEditingStories(false);
    setMoveStoryId('');
    if (!archiveActiveRef.current) setCompiledAt(current => keepPlannedEditionDate(current));
  };
  const relocateStory = (storyId, destination) => {
    const drafts = readStoryDrafts();
    if (!validStoryDrafts(drafts)) return false;
    setSiteConfig(current => {
      const base = applyStoryDrafts(current, drafts);
      const moved = moveArticleInConfig(base, daily?.articles ?? [], storyId, destination, excludedStoryIds);
      return moved === base ? base : markStoryEdited(moved, storyId);
    });
    if (!archiveActiveRef.current) setCompiledAt(current => keepPlannedEditionDate(current));
    return true;
  };
  const moveStory = destination => relocateStory(moveStoryId, destination);
  const toggleLeadStory = storyId => {
    const drafts = readStoryDrafts();
    if (!validStoryDrafts(drafts)) return;
    setSiteConfig(current => {
      const base = applyStoryDrafts(current, drafts);
      const moved = toggleLeadStoryInConfig(base, daily?.articles ?? [], storyId, excludedStoryIds);
      return moved === base ? base : markStoryEdited(moved, storyId);
    });
    if (!archiveActiveRef.current) setCompiledAt(current => keepPlannedEditionDate(current));
  };
  const deleteStory = (storyId, reason) => {
    const article = displayedArticles.find(item => item.id === storyId);
    const drafts = readStoryDrafts();
    delete drafts[storyId];
    if (!validStoryDrafts(drafts)) return;
    setSiteConfig(current => {
      const base = removeStoryFromConfig(applyStoryDrafts(current, drafts), storyId);
      return article ? recordEditorialRejection(base, article, reason) : base;
    });
    setDaily(current => removeStoryFromEdition(current, storyId));
    setExcludedStoryIds(current => new Set([...current].filter(id => id !== storyId)));
    setMoveStoryId(current => current === storyId ? '' : current);
    setToast('Story deleted. Save edits to publish the change.');
  };
  const keepStoryTextInline = event => { if (event.key === 'Enter') event.preventDefault(); };
  const updateControls = () => daily && <div className="daily-downloads">
    {isEditor && <button className="daily-action daily-edit" type="button" aria-label="Open scrape news" title={!canEditEdition ? "This edition is archived and read-only" : "Scrape news, import, publish and clear stories"} disabled={!canEditEdition || editingStories} onClick={() => setScrapingOpen(true)}><svg className="transfer-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5v-2a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2"/><path d="M3.5 12h12m-4-4 4 4-4 4"/></svg></button>}
    {isEditor && <button className="daily-action daily-edit" type="button" aria-label="Add articles" title={!canEditEdition ? "This edition is archived and read-only" : "Add article"} disabled={!canEditEdition} onClick={() => setAddingArticles(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>}
    {isEditor && <button className="daily-action daily-edit" type="button" aria-label={editingStories ? 'Save edits' : 'Edit update'} title={!canEditEdition ? 'This edition is archived and read-only' : editingStories ? 'Save text and story changes' : 'Edit text and stories'} aria-pressed={editingStories} disabled={!canEditEdition || (!displayedArticles.length && !editingStories)} onClick={toggleStoryEditing}><svg viewBox="0 0 24 24" aria-hidden="true">{editingStories ? <path d="m4 12 5 5L20 6"/> : <><path d="m4.5 19.5 4.1-.9L19 8.2 15.8 5 5.4 15.4l-.9 4.1Z"/><path d="m13.7 7.1 3.2 3.2"/></>}</svg></button>}
    <button className={`daily-action daily-edit ${headlineOnly ? 'is-active' : ''}`} type="button" aria-label={headlineOnly ? 'Show full view' : 'Show compressed view'} title={editingStories ? 'Save edits before switching views' : headlineOnly ? 'Show full view with summaries' : 'Show compressed view without summaries'} aria-pressed={headlineOnly} disabled={editingStories} onClick={() => { rememberReadingPosition(); setHeadlineOnly(current => !current); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14"/>{!headlineOnly && <path d="M5 15h14"/>}</svg></button>
    <button className="daily-action daily-download" type="button" aria-label="Download update" title="Download Word file" disabled={!selectedArticles.length || editingStories} onClick={downloadManagedDocx}><svg className="download-tray-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v12.5m-4.5-4.5L12 15l4.5-4.5"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg></button>
    {isEditor && <button className="daily-action daily-edit" type="button" aria-label="Send published update by Gmail" title={!canEditEdition ? "This edition is archived and read-only" : "Send email"} disabled={!canEditEdition || !selectedArticles.length || editingStories || sendingGmail} onClick={() => setSendDialogOpen(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3.5 10.5 17-7-7 17-3-7-7-3Z"/><path d="m10.5 13.5 10-10"/></svg></button>}
    <button className="daily-action daily-edit" type="button" aria-label="Export spreadsheet" title="Export to spreadsheet" disabled={!selectedArticles.length || editingStories || exportingSheet} onClick={exportSpreadsheet}><svg className="transfer-icon export-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4H5.5A2.5 2.5 0 0 0 3 6.5v12A2.5 2.5 0 0 0 5.5 21h12a2.5 2.5 0 0 0 2.5-2.5v-4"/><path d="M11.5 12.5 21 3m-4.5 0H21v4.5"/></svg></button>
    {isEditor && <button className="daily-action daily-edit" type="button" aria-label="Save and archive" title={!canEditEdition ? "This edition is already archived" : "Save and archive"} disabled={!canEditEdition || archiveBusy || editingStories} onClick={() => setArchiveConfirmOpen(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5.5 9v10.5h13V9M9 14h6"/></svg></button>}
    <div className="edition-calendar-anchor" ref={calendarAnchorRef}><button className="daily-action daily-edit" type="button" aria-label="Calendar" title="Calendar" aria-expanded={calendarOpen} onClick={() => setCalendarOpen(value => !value)}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M7.5 3.5v3m9-3v3M3.5 10h17M8 14h2m4 0h2m-8 3.5h2"/></svg></button>{calendarOpen && <EditionCalendar dates={archiveDates} currentDate={currentDateKey} liveDate={isEditor ? editionDateKey(liveBackupRef.current?.compiledAt || compiledAt) : ''} onSelect={showArchive} onClose={() => setCalendarOpen(false)}/>}</div>
    <button className="daily-action daily-edit daily-search-toggle" type="button" aria-label="Search update" title="Search within the update" aria-expanded={updateSearchOpen} onClick={() => setUpdateSearchOpen(current => !current)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.7" cy="10.7" r="6.3"/><path d="m15.4 15.4 4.8 4.8"/></svg></button>
    {updateSearchOpen && <div className="update-search" role="search" aria-label="Search update"><input autoFocus type="search" value={updateSearchText} onChange={event => setUpdateSearchText(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setUpdateSearchOpen(false); if (event.key === 'Enter' && updateSearchResults.length) { event.preventDefault(); setActiveSearchResult(current => (current + (event.shiftKey ? -1 : 1) + updateSearchResults.length) % updateSearchResults.length); } }} placeholder="Find text in update" aria-label="Find text in update"/>{updateSearchQuery && <span role="status">{updateSearchResults.length ? `${Math.min(activeSearchResult + 1, updateSearchResults.length)} of ${updateSearchResults.length} stories` : 'No matches'}</span>}<button type="button" aria-label="Previous match" disabled={!updateSearchResults.length} onClick={() => setActiveSearchResult(current => (current - 1 + updateSearchResults.length) % updateSearchResults.length)}>↑</button><button type="button" aria-label="Next match" disabled={!updateSearchResults.length} onClick={() => setActiveSearchResult(current => (current + 1) % updateSearchResults.length)}>↓</button><button type="button" aria-label="Close search" onClick={() => setUpdateSearchOpen(false)}>×</button></div>}
  </div>;
  const highlightSearch = (value, emphasizeOsce = false) => {
    const text = String(value || '');
    const renderPart = (part, key) => emphasizeOsce
      ? splitOsceMentions(part).map((segment, index) => index % 2
        ? <span className="story-osce" key={`${key}-${index}`}>{segment}</span>
        : segment)
      : part;
    if (!updateSearchOpen || !updateSearchQuery) return renderPart(text, 0);
    const lower = text.toLocaleLowerCase();
    const parts = [];
    let from = 0;
    let match = lower.indexOf(updateSearchQuery, from);
    while (match !== -1) {
      parts.push(renderPart(text.slice(from, match), from), <mark key={match}>{renderPart(text.slice(match, match + updateSearchQuery.length), match)}</mark>);
      from = match + updateSearchQuery.length;
      match = lower.indexOf(updateSearchQuery, from);
    }
    parts.push(renderPart(text.slice(from), from));
    return parts;
  };
  const jumpToSection = (event, index) => {
    const target = document.getElementById(`daily-section-${index}`);
    if (!target) return;
    event.preventDefault();
    scrollReportTo(target, 12);
    history.replaceState(null, '', `#daily-section-${index}`);
  };
  const dropAtPoint = (x, y, movedId) => {
    const element = document.elementFromPoint(x, y)?.closest('[data-drop-kind]');
    if (!element) return null;
    const { dropKind, sectionId, subsection = '', country = '', storyId } = element.dataset;
    if (dropKind === 'story') {
      if (storyId === movedId) return null;
      const after = y > element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2;
      return { key: `story:${storyId}:${after ? 'after' : 'before'}`, destination: { sectionId, subsection, country, anchorId: storyId, after } };
    }
    return { key: `${dropKind}:${sectionId}:${subsection}:${country}`, destination: { sectionId, subsection, country } };
  };
  const startStoryDrag = (event, storyId) => {
    if (!editingStories || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragRef.current = { storyId, x: event.clientX, y: event.clientY, started: false };
  };
  const moveStoryDrag = event => {
    const drag = pointerDragRef.current;
    if (!drag) return;
    if (!drag.started && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    drag.started = true;
    event.preventDefault();
    const hit = dropAtPoint(event.clientX, event.clientY, drag.storyId);
    setDropTarget(hit?.key || '');
    const scroller = document.querySelector('.daily-scroll');
    if (scroller) {
      if (getComputedStyle(scroller).overflowY === 'visible') {
        if (event.clientY < 48) window.scrollBy(0, -18);
        else if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 18);
        return;
      }
      const box = scroller.getBoundingClientRect();
      if (event.clientY < box.top + 48) scroller.scrollTop -= 18;
      else if (event.clientY > box.bottom - 48) scroller.scrollTop += 18;
    }
  };
  const finishStoryDrag = event => {
    const drag = pointerDragRef.current;
    pointerDragRef.current = null;
    setDropTarget('');
    if (!drag?.started) return;
    const hit = dropAtPoint(event.clientX, event.clientY, drag.storyId);
    if (hit) relocateStory(drag.storyId, hit.destination);
  };
  const publishNativeDraft = async edition => {
    if (!isEditor) throw new Error('Sign in as the editor first.');
    if (!Array.isArray(edition?.articles) || !edition.checkedAt) throw new Error('The completed draft is incomplete.');
    if (savingRef.current) throw new Error('Another save is in progress. Please try again.');
    savingRef.current = true;
    setSaveStatus('Publishing draft…');
    const pending = pendingBodiesRef.current;
    try {
      const archivedStories = archivedStoriesFromRows(await loadArchiveSnapshots());
      const archiveDuplicates = [];
      const fresh = latestCollectionArticles(edition).filter(item => {
        const match = findArchivedDuplicate(item, archivedStories);
        if (!match) return true;
        archiveDuplicates.push({ ...item, reason: `Duplicate. Reported on ${archivedEditionDate(match.editionDate)}` });
        return false;
      });
      const leadSelection = ensureRequiredLeads(fresh, edition.leadOrigins);
      const incoming = leadSelection.articles.map(item => ({ ...item, addedBy: contributor, ingestMethod: item.ingestMethod || 'scrape' }));
      const update = appendScrapedEdition(daily || {}, { ...edition, articles: incoming, leadOrigins: leadSelection.leadOrigins, publicationMode: 'manual' }, (siteConfig.customArticles || []).map(item => item.url));
      const added = update.articles.length - (daily?.articles?.length || 0);
      const nextSiteConfig = { ...extendSiteConfigForImportedPlacements(siteConfig, incoming), leadOrigins: { ...siteConfig.leadOrigins, ...leadSelection.leadOrigins },
        rejectedReview: { checkedAt: edition.checkedAt, deletedIds: siteConfig.rejectedReview?.checkedAt === edition.checkedAt ? siteConfig.rejectedReview.deletedIds : [], archiveDuplicates } };
      const latestArchive = (await listArchives()).find(item => item.locked);
      const nextCompiledAt = keepWorkingEditionAfterArchive(compiledAt, edition.checkedAt, latestArchive?.edition_date);
      const payload = sharedPayload(update, nextSiteConfig, excludedStoryIds, nextCompiledAt);
      const bodies = [...new Map([...(pending?.bodies || []), ...incoming.filter(item => item.url && item.body).map(item => ({ url: item.url, heading: item.title || '', body: item.body, translated: item.translated === true }))].map(item => [item.url, item])).values()];
      const revision = await publishSharedEdition(sharedRevisionRef.current, payload, { replace: false, bodies });
      sharedRevisionRef.current = revision;
      savedPayloadRef.current = JSON.stringify(payload);
      if (pendingBodiesRef.current === pending) pendingBodiesRef.current = null;
      setDaily(update);
      setSiteConfig(nextSiteConfig);
      setCompiledAt(nextCompiledAt);
      importedModeRef.current = false;
      setImportedMode(false);
      setStaticPreview(false);
      dismissCompletedScrape();
      setScrapingOpen(false);
      clearNativeDraft();
      setSaveStatus('Saved for everyone');
      setToast(`Added ${added} ${added === 1 ? 'new story' : 'new stories'} from the scrape${archiveDuplicates.length ? `; ${archiveDuplicates.length} already reported ${archiveDuplicates.length === 1 ? 'story' : 'stories'} moved to Rejected` : ''}. Saved for everyone.`);
    } catch (failure) {
      setSaveStatus(`Not published: ${failure.message}`);
      throw failure;
    } finally { savingRef.current = false; }
  };
  const approveRejectedStory = async (item, placement, draftCheckedAt) => {
    if (!isEditor) throw new Error('Sign in as an editor first.');
    const url = String(item.url || '');
    if (!/^https:\/\//i.test(url) || !item.title || !item.sourceName) throw new Error('This rejected story needs an original HTTPS URL, headline and agency.');
    const section = siteConfig.sections.find(entry => entry.id === placement.sectionId && entry.visible);
    if (!section || (placement.subsection && !section.subsections.includes(placement.subsection))) throw new Error('Choose a valid section and subsection or place the story directly under its section.');
    if (!Number.isFinite(Date.parse(placement.publishedAt))) throw new Error('Enter a valid publication date.');
    if (siteConfig.customArticles.length >= 100) throw new Error('The update has reached its 100 added-story limit.');
    const key = canonicalArticleUrl(url);
    if ([...(daily?.articles || []), ...siteConfig.customArticles].some(article => canonicalArticleUrl(article.url) === key))
      throw new Error('This article is already in the DNU.');
    const article = {
      id: `rejected-${crypto.randomUUID()}`, url, sourceId: item.sourceId || 'manual', sourceName: item.sourceName,
      title: item.title, summary: item.summary || '', publishedAt: new Date(placement.publishedAt).toISOString(),
      sectionId: section.id, subsection: placement.subsection, country: section.id === 'Miscellaneous' ? placement.country : '',
      ingestMethod: 'scrape', manualOverride: true, reviewed: true, addedBy: contributor
    };
    if (item.body) {
      const body = { url, heading: item.title, body: item.body };
      try { await storeArticleBodies([body]); } catch (failure) { if (!sharedEnabled) throw failure; }
      if (sharedEnabled) {
        const prior = pendingBodiesRef.current?.bodies || [];
        pendingBodiesRef.current = { replace: false, bodies: [...new Map([...prior, body].map(entry => [entry.url, entry])).values()] };
      }
    }
    setSaveStatus('Saving approved story…');
    setSiteConfig(current => ({ ...dismissRejectedStory(recordEditorialDecision(current, item, 'approve', placement), draftCheckedAt, item.id), customArticles: [...current.customArticles, article] }));
  };
  const notice = editionNotice(daily?.publicationMode);

  return <div className="app-shell" data-mode={viewConfig.darkMode ? 'dark' : 'light'} data-button-style="crystal" data-empty-edition={selectedArticles.length === 0} style={themeStyle}>
    <header className="topbar"><div className="brand-text"><h1 id="daily-update-title"><span className="brand-name">{siteConfig.brandName}<span className="brand-slash"> /</span></span>{' '}<span className="update-name">{siteConfig.updateTitle}</span></h1><span className="header-date">{publicEditionVisible && daily && compiledAt && <><span className="header-date-line"><span className="header-date-value">{reportEndDateLabel(compiledAt)}</span><span className="edition-date-arrows"><button type="button" aria-label="Previous edition" title="Previous edition" disabled={!previousDate} onClick={() => showArchive(previousDate)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4.5 9.5 12l5 7.5"/></svg></button><button type="button" aria-label="Next edition" title="Next edition" disabled={!activeArchive || (!isEditor && !nextDate)} onClick={goNextEdition}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4.5 14.5 12l-5 7.5"/></svg></button></span></span> {selectedArticles.length > 0 && <span className="edition-notice"><strong>{notice.label}</strong> {notice.detail}{notice.continuation && <><br className="weekday-notice-break"/><span className="weekday-notice-continuation">{notice.continuation}</span></>}{notice.caution && <><br/>{notice.caution}</>}</span>}</>}</span></div><div className={`header-actions ${isEditor ? 'editor-actions' : ''}`}>{publicEditionVisible && siteConfig.showUpdate && updateControls()}<div className="site-utilities">{isEditor && (!activeArchive || isOwner) && <button className="site-utility" type="button" aria-label="Manage site" title="Settings" onClick={() => { setManagerTab(activeArchive?.locked || liveArchive ? 'Archive' : 'Scope'); setManaging(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 2-.5 2.1-1.5.6-1.8-1.1-2.7 2.7 1.1 1.8L4 9.6l-2 .4v4l2 .4.6 1.5-1.1 1.8 2.7 2.7 1.8-1.1 1.5.6L10 22h4l.5-2.1 1.5-.6 1.8 1.1 2.7-2.7-1.1-1.8.6-1.5 2-.4v-4l-2-.4-.6-1.5 1.1-1.8-2.7-2.7L16 4.7l-1.5-.6L14 2h-4Z"/><circle cx="12" cy="12" r="3"/></svg></button>}<button className="site-utility" type="button" aria-label={viewConfig.darkMode ? 'Light mode' : 'Dark mode'} title={viewConfig.darkMode ? 'Light mode' : 'Dark mode'} aria-pressed={viewConfig.darkMode} onClick={() => isEditor ? changePersonalAppearance({ darkMode: !viewConfig.darkMode }) : setSiteConfig(current => ({ ...current, darkMode: !current.darkMode }))}><svg viewBox="0 0 24 24" aria-hidden="true">{viewConfig.darkMode ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></> : <path d="M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z" fill="currentColor" stroke="none"/>}</svg></button><button className="site-utility" type="button" aria-label={isEditor ? 'Log out' : 'Log in'} title={isEditor ? 'Log out' : 'Log in'} onClick={async () => { if (isEditor) { await sharedClient.auth.signOut(); if (archiveActiveRef.current) await showArchive(''); publicArchiveRequestRef.current = ''; setEditorUser(null); setManaging(false); setEditingStories(false); } else setLoginOpen(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M13 8l4 4-4 4M9 12h8"/></svg></button></div></div>
    <div className="header-feedback" title={toast || (isEditor ? saveStatus : '')}>
      {toast ? <div className={`toast ${toast.startsWith('Not published:') ? 'toast-error' : toast.includes('Publishing for everyone…') ? 'toast-pending' : ''}`} role={toast.startsWith('Not published:') ? 'alert' : 'status'} onClick={() => setToast('')}>{toast} ×</div> : isEditor && saveStatus ? <span className="shared-save-status" role="status">{saveStatus}</span> : null}
    </div>
    <div className="daily-heading">{dailySections.length > 0 && <nav className="daily-section-nav" aria-label="Update sections">{dailySections.map(({ sectionId, section }, index) => <a key={sectionId} className={(activeSectionId || dailySections[0].sectionId) === sectionId ? 'is-active' : ''} href={`#daily-section-${index}`} aria-label={section} title={section} onClick={event => { setActiveSectionId(sectionId); jumpToSection(event, index); }}><span className="section-label-full" aria-hidden="true">{section}</span><span className="section-label-compact" aria-hidden="true">{compactSectionLabels[section] || section}</span></a>)}</nav>}</div>
</header>
    {sharedError && <div className="shared-warning" role="alert">{sharedError}</div>}
    {!publicEditionVisible && !sharedError && <div className="shared-warning" role="status">{!archivesLoaded || archiveDates.length ? "Loading latest archived edition…" : "No archived editions are available yet."}</div>}
    {siteConfig.showSources && <button className="sources-edge" type="button" aria-label="Open sources" onMouseEnter={() => setSourceDrawerOpen(true)} onClick={() => setSourceDrawerOpen(true)}/>}
    {sourceDrawerOpen && <button className="source-drawer-scrim" type="button" aria-label="Close sources" onClick={() => setSourceDrawerOpen(false)}/>}
    <div className={`workspace ${siteConfig.showSources ? '' : 'no-sidebar'}`}>
      {siteConfig.showSources && <aside id="source-drawer" className={`sidebar ${sourceDrawerOpen ? 'is-open' : ''}`} style={{ '--source-drawer-width': `${sourceDrawerWidth}px` }} aria-hidden={!sourceDrawerOpen} inert={!sourceDrawerOpen} onMouseLeave={() => { if (window.innerWidth > 600) setSourceDrawerOpen(false); }}>
        <div className="sidebar-heading"><h2>Sources <em>{sources.length}</em></h2></div>
        <label className="search-box"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search sources" aria-label="Search sources"/><kbd>⌘ K</kbd></label>
        <select className="group-select" value={group} onChange={e => setGroup(e.target.value)} aria-label="Filter source region">{groups.map(x => <option key={x}>{x}</option>)}</select>
        <div className="source-list">{visibleSources.map(x => <button key={x.id} className={`source-row ${websiteSourceId === x.id ? 'active' : ''}`} onClick={() => { setWebsiteSourceId(x.id); setSourceDrawerOpen(false); }} aria-label={`Show ${x.name} website beside the daily news update`}><span className="source-icon">{x.name[0]}</span><span className="source-copy"><strong>{x.name}</strong></span><span className="source-arrow">›</span></button>)}{!visibleSources.length && <p className="no-sources">No sources match this search.</p>}</div>
        <div className="sidebar-foot"><span className="pulse"/> {sources.length} visible sources</div>
      </aside>}
      <main className={`main-panel ${websiteSource ? 'with-website' : ''}`}>
        <div className={`reading-layout ${websiteSource ? 'website-open' : ''}`}>
        {publicEditionVisible && siteConfig.showUpdate && <section className={`daily-update ${viewConfig.sectionHeadingUppercase ? 'uppercase-headings' : ''} ${headlineOnly && !editingStories ? 'headline-only' : ''}`} aria-labelledby="daily-update-title">
          {daily && <div className="daily-scroll" role="region" aria-label="Daily update stories" tabIndex={0}>
            <div className="daily-section-grid" style={{ "--reading-columns": readingColumnCount }}>{Array.from({ length: readingColumnCount }, (_, column) => <div className="daily-section-column" key={column}>{dailySections.map(({ sectionId, section, subsections }, sectionIndex) => sectionColumns[sectionIndex] === column && <div className={`daily-section ${sectionId === 'Lead stories' ? 'lead-section' : ''}`} id={`daily-section-${sectionIndex}`} data-section-id={sectionId} key={sectionId} style={{ order: sectionIndex }}>
              <h3 data-drop-kind="section" data-section-id={sectionId} className={dropTarget === `section:${sectionId}::` ? 'story-drop-target' : ''}>{highlightSearch(section)}</h3>
              {subsections.map(([subsection, items]) => <div key={subsection || 'direct'}>
                {subsection && <h4 data-drop-kind="subsection" data-section-id={sectionId} data-subsection={subsection} className={`${section === 'Miscellaneous' ? 'plain-topic topic-heading' : sectionId === 'Lead stories' && subsection === 'Middle East' ? 'topic-heading' : ''} ${dropTarget === `subsection:${sectionId}:${subsection}:` ? 'story-drop-target' : ''}`}>{highlightSearch(reportHeadingLabel(subsection))}</h4>}
                {items.map((item, index) => <React.Fragment key={item.id}>
                  {item.country && (index === 0 || items[index - 1].country !== item.country) && <h5 data-drop-kind="country" data-section-id={sectionId} data-subsection={subsection} data-country={item.country} className={`daily-country ${dropTarget === `country:${sectionId}:${subsection}:${item.country}` ? 'story-drop-target' : ''}`}>{highlightSearch(reportHeadingLabel(item.country))}</h5>}
                  <article data-drop-kind="story" data-section-id={item.sectionId} data-subsection={item.subsection || ''} data-country={item.country || ''} data-story-id={item.id} className={`daily-story ${editingStories ? 'daily-story-editing' : ''} ${updateSearchOpen && updateSearchIds.has(item.id) ? 'search-match' : ''} ${updateSearchOpen && updateSearchResults[Math.min(activeSearchResult, updateSearchResults.length - 1)]?.id === item.id ? 'active-search-match' : ''} ${dropTarget === `story:${item.id}:before` ? 'story-drop-before' : ''} ${dropTarget === `story:${item.id}:after` ? 'story-drop-after' : ''}`}>
                    {editingStories && <div className="story-edit-tools">
                      <button type="button" className="story-drag-handle" aria-label={`Drag story: ${item.title}`} title="Drag to another visible heading or story" onPointerDown={event => startStoryDrag(event, item.id)} onPointerMove={moveStoryDrag} onPointerUp={finishStoryDrag} onPointerCancel={() => { pointerDragRef.current = null; setDropTarget(''); }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/></svg></button>
                      <button type="button" className="story-move-button" aria-label={`Move story: ${item.title}`} title="Move to another section, country or organisation" onClick={() => setMoveStoryId(item.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg></button>
                      <button type="button" className={`story-star-button ${item.sectionId === 'Lead stories' ? 'is-lead' : ''}`} aria-label={`${item.sectionId === 'Lead stories' ? 'Remove from' : 'Add to'} lead stories: ${item.title}`} aria-pressed={item.sectionId === 'Lead stories'} title={item.sectionId === 'Lead stories' ? 'Return to original country' : 'Make lead story'} onClick={() => toggleLeadStory(item.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg></button>
                      <DeleteReasonPicker title={item.title} editorialLearning={siteConfig.editorialLearning} buttonClass="story-delete-button" buttonTitle="Delete story from the update" onDelete={reason => deleteStory(item.id, reason)}/>
                    </div>}
                    <div className="daily-story-content">{editingStories ? <><p className="daily-story-inline-edit" style={storyAttributionStyle(item, storyOrigin(item))}><span className="story-origin-highlight"><strong contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit headline" data-edit-field="title" onKeyDown={keepStoryTextInline}>{reportStoryText(item, headlineOnly).headline}</strong>{' '}<span contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit summary" data-edit-field="summary" data-placeholder="Add summary" onKeyDown={keepStoryTextInline}>{reportStoryText(item).summary}</span>{' '}(<span contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit agency" data-edit-field="sourceName" onKeyDown={keepStoryTextInline}>{item.sourceName}</span>){' '}<time className="daily-story-date" dateTime={item.publishedAt || ''} contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit article date" data-edit-field="publishedAt" data-placeholder="22.11.2026" onKeyDown={keepStoryTextInline}>{Number.isFinite(Date.parse(item.publishedAt)) ? reportNumericDateLabel(item.publishedAt) : ''}</time></span></p><StoryBadges article={item}/></> : <p><a className="daily-story-headline" href={item.url} target="_blank" rel="noopener noreferrer"><strong>{highlightSearch(reportStoryText(item, headlineOnly).headline, true)}</strong></a>{!headlineOnly && item.summary && <> {highlightSearch(reportStoryText(item).summary, true)}</>} <span className="daily-story-agency">{highlightSearch(item.sourceName)}</span>{Number.isFinite(Date.parse(item.publishedAt)) && <> <time className="daily-story-date" dateTime={item.publishedAt}>{highlightSearch(reportNumericDateLabel(item.publishedAt))}</time></>}</p>}{duplicateMatches.has(item.id) && !dismissedDuplicateIds.has(item.id) && <span className="story-duplicate-flag" style={{ '--duplicate-hue': duplicateGroupHue(duplicateMatches.get(item.id).number) }} title={duplicateMatches.get(item.id).matches.map(other => `${other.sourceName}: ${other.title}`).join('\n')}>Possible duplicate · Group {duplicateMatches.get(item.id).number} · {duplicateMatches.get(item.id).matches.map(other => other.sourceName).join(', ')} <button type="button" className="story-duplicate-dismiss" aria-label={`Dismiss possible duplicate notice for ${item.title}`} title="Dismiss possible duplicate notice" onClick={() => setDismissedDuplicateIds(current => new Set([...current, item.id]))}>×</button></span>}</div>
                  </article>
                </React.Fragment>)}
              </div>)}
            </div>)}</div>)}</div>
            {!readingArticles.length && <p className="daily-empty">{displayedArticles.length ? isEditor ? 'No stories are selected. Press Edit to choose stories for this update.' : 'No stories are selected for this update.' : isEditor ? 'No stories yet. Open Scrape news to import articles.' : 'No stories have been published yet.'}</p>}
            {selectedArticles.length > 0 && <div className="daily-disclaimer"><p><strong>Disclaimer:</strong> {disclaimerFirst}</p><p>{disclaimerSecond}</p></div>}
            {coverageNote && selectedArticles.length > 0 && <p className="daily-coverage">{coverageNote}</p>}
          </div>}
        </section>}
        {websiteSource && <section className="website-panel" aria-label={`${websiteSource.name} website`}><div className="website-panel-heading"><div><span className="eyebrow">SOURCE WEBSITE</span><h2>{websiteSource.name}</h2></div><button onClick={() => setWebsiteSourceId('')} aria-label="Close source website">×</button></div><div className="website-panel-actions"><a href={websiteSource.url} target="_blank" rel="noopener noreferrer">Open website in new tab ↗</a></div><p>{isEditor ? 'To add an article, copy its link address, then paste it into Add.' : 'Some publishers block display here; use the link above if this panel stays blank.'}</p><iframe key={websiteSource.id} src={websiteSource.url} title={`${websiteSource.name} website`} referrerPolicy="no-referrer" loading="lazy"/></section>}
        </div>

      </main>
    </div>
    {isEditor && showScrapeNotice(scrapeStatus, { dialogOpen: scrapingOpen, dismissedRunId: dismissedScrapeRunId, hiddenBefore: scrapeNoticeHiddenBefore, now: scrapeNoticeClock }) && <button type="button" className="scrape-live-status" role="status" onClick={() => { dismissCompletedScrape(); setScrapingOpen(true); }}><strong>{scrapeStatus.state === 'complete' ? 'Scrape complete' : 'Scraping news'}</strong><span>{scrapeStatus.message}</span><small>{scrapeStatus.state === 'complete' ? 'Publish draft' : 'Open progress'}</small></button>}
    {spreadsheetResults && <div className="add-backdrop" onClick={() => setSpreadsheetResults(null)}><section className="add-dialog spreadsheet-results" role="dialog" aria-modal="true" aria-labelledby="spreadsheet-results-title" onClick={event => event.stopPropagation()}><div className="add-dialog-heading"><h2 id="spreadsheet-results-title">Spreadsheet export results</h2><button type="button" aria-label="Close export results" onClick={() => setSpreadsheetResults(null)}>×</button></div><p>{spreadsheetResults.downloaded ? `Downloaded ${spreadsheetResults.exported} of ${spreadsheetResults.attempted} visible full articles.` : `No spreadsheet downloaded. ${spreadsheetResults.exported} of ${spreadsheetResults.attempted} articles available.`}</p>{spreadsheetResults.error && <p role="alert">{spreadsheetResults.error}</p>}{spreadsheetResults.failures.length > 0 && <><h3>{spreadsheetResults.failures.length} unavailable</h3><ul>{spreadsheetResults.failures.map((failure, index) => <li key={index}>{failure}</li>)}</ul></>}<div className="add-dialog-actions"><button type="button" onClick={() => setSpreadsheetResults(null)}>Close</button></div></section></div>}
    {isEditor && managing && <SiteManager archiveOnly={Boolean(activeArchive?.locked)} editionLocked={Boolean(liveArchive)} archives={archives} onOpenArchive={showArchive} onUnlockArchive={unlockPreviousEdition} onDeleteArchive={deletePreviousEdition} initialTab={managerTab} config={siteConfig} appearanceConfig={viewConfig} onAppearanceChange={changePersonalAppearance} onAppearanceReset={resetPersonalAppearance} setConfig={setSiteConfig} articles={daily?.articles ?? preparedUpdate.articles} baseSources={config?.sources ?? []} accountProfile={editorUser.editorProfile} onApproveRejected={approveRejectedStory} onRecipientsChange={setSelectedMailRecipients} onClose={() => setManaging(false)}/>}
    {isEditor && sendDialogOpen && <SendGmailDialog recipients={selectedMailRecipients || []} loading={selectedMailRecipients === null} subject={`[TEST] ${emailSubject(compiledAt)}`} articleCount={selectedArticles.length} onSave={saveGmailRecipients} onSend={sendPublishedGmail} onClose={() => setSendDialogOpen(false)}/>}
    {archiveConfirmOpen && <div className="add-backdrop" onClick={() => { if (!archiveBusy) setArchiveConfirmOpen(false); }}><section className="add-dialog archive-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-confirm-title" onClick={event => event.stopPropagation()}><div className="add-dialog-heading"><h2 id="archive-confirm-title">Archive edition</h2><button type="button" aria-label="Close archive confirmation" disabled={archiveBusy} onClick={() => setArchiveConfirmOpen(false)}>×</button></div><p>Archive this edition? You will not be able to edit it or add stories after archiving.</p><div className="add-dialog-actions"><button type="button" className="archive-confirm-action" disabled={archiveBusy} onClick={async () => { if (await saveAndArchive()) setArchiveConfirmOpen(false); }}>Archive</button><button type="button" disabled={archiveBusy} onClick={() => setArchiveConfirmOpen(false)}>Cancel</button></div></section></div>}
    {isEditor && scrapingOpen && <div className="add-backdrop" onClick={closeScrapeDialog}><section className="add-dialog scrape-dialog" role="dialog" aria-modal="true" aria-labelledby="scrape-dialog-title" onClick={event => event.stopPropagation()}><div className="add-dialog-heading"><h2 id="scrape-dialog-title">Scrape news</h2><button type="button" aria-label="Close scrape status" onClick={closeScrapeDialog} disabled={importBusy}>×</button></div><NativeCollection onPublish={publishNativeDraft} onClear={() => setClearPromptOpen(true)} hasStories={Boolean((daily?.articles.length || 0) + (siteConfig.customArticles?.length || 0))} interactionDisabled={importBusy}/><hr className="scrape-import-divider"/><ImportSpreadsheetDialog sections={siteConfig.sections} customCountries={siteConfig.customCountries} existingArticles={[...archivedImportReference.articles, ...preparedUpdate.articles, ...(daily?.articles ?? [])]} sources={configuredSources} editorialLearning={siteConfig.editorialLearning} importedMode={importedMode} sharedMode={sharedEnabled} onImport={importSpreadsheet} onRestore={restorePublishedUpdate} onReviewReject={(item, reason) => setSiteConfig(current => recordEditorialRejection(current, item, reason))} onBusyChange={setImportBusy}/><details className="scrape-log-details"><summary>Scrape log</summary><ScrapeLog/></details></section></div>}
    {clearPromptOpen && <div className="add-backdrop archive-clear-backdrop" onClick={() => setClearPromptOpen(false)}><section className="add-dialog archive-clear-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-clear-title" onClick={event => event.stopPropagation()}><div className="add-dialog-heading"><h2 id="archive-clear-title">Clear stories</h2><button type="button" aria-label="Close" onClick={() => setClearPromptOpen(false)}>×</button></div><p>{activeArchive ? 'Clear all stories from this unlocked edition? Save and archive afterward to keep the change.' : 'Save and archive this edition before clearing all stories?'}</p><div className="add-dialog-actions">{!activeArchive && <button type="button" disabled={archiveBusy} onClick={async () => { if (await saveAndArchive()) { await showArchive(''); setClearPromptOpen(false); clearCurrentUpdate(); } }}>Save and archive</button>}<button type="button" disabled={archiveBusy} onClick={() => { setClearPromptOpen(false); clearCurrentUpdate(); }}>Clear</button><button type="button" disabled={archiveBusy} onClick={() => setClearPromptOpen(false)}>Cancel</button></div></section></div>}
    {isEditor && addingArticles && daily && <AddArticlesDialog sections={siteConfig.sections} sources={configuredSources} customCountries={siteConfig.customCountries} existingArticles={selectedArticles} remainingSlots={100 - siteConfig.customArticles.length} onAdd={async (article, placement, body) => { if (body?.body) { try { await storeArticleBodies([body]); } catch (error) { if (!sharedEnabled) throw error; } if (sharedEnabled) { const prior = pendingBodiesRef.current?.bodies || []; pendingBodiesRef.current = { replace: false, bodies: [...new Map([...prior, body].map(item => [item.url, item])).values()] }; } } setSiteConfig(current => { const added = addCustomArticleInConfig(current, { ...article, addedBy: contributor }, placement); return added === current ? current : recordAddedArticle(added, article); }); if (!archiveActiveRef.current) setCompiledAt(current => keepPlannedEditionDate(current)); }} onClose={() => setAddingArticles(false)}/>}
    {isEditor && editingStories && storyToMove && <MoveStoryDialog story={storyToMove} sections={siteConfig.sections} articles={displayedArticles} customCountries={siteConfig.customCountries} onMove={moveStory} onClose={() => setMoveStoryId('')}/>}
    {loginOpen && <EditorLoginDialog onLogin={user => { setEditorUser(user); setLoginOpen(false); }} onClose={() => setLoginOpen(false)}/>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
