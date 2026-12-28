import { describe, it, expect, beforeEach, vi } from 'vitest';
import { registerContainerElement } from '../../src/store/noteEditorHostStore';
import fs from 'fs';
import path from 'path';

describe('Bloc Editor Tag Scoring and Default Tag System', () => {
  let tokenizeTitle;
  let calculateTitleSimilarity;
  let computeTagScores;
  let populateTagEditor;
  let readTagEditor;

  let setManifest;

  beforeEach(async () => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();

    const { installUtilsModule, tokenizeTitle: tt, calculateTitleSimilarity: cts, computeTagScores: ctsc } = await import('../../src/modules/utils');
    installUtilsModule();
    const { installOverlayModule } = await import('../../src/modules/overlay');
    globalThis.window = globalThis;
    globalThis.t = (k, params) => k;
    globalThis.manifest = [];
    globalThis.todosManifest = [];
    installOverlayModule();

    const env = {
      populateTagEditor: globalThis.populateTagEditor,
      readTagEditor: globalThis.readTagEditor,
      setManifest: (m) => { globalThis.manifest = m; }
    };

    tokenizeTitle = tt;
    calculateTitleSimilarity = cts;
    computeTagScores = ctsc;
    populateTagEditor = env.populateTagEditor;
    readTagEditor = env.readTagEditor;
    setManifest = env.setManifest;
  });

  it('tokenizes titles by removing stop words and punctuation', () => {
    expect(typeof tokenizeTitle).toBe('function');
    const tokens = tokenizeTitle('Sync with Alice on the Frontend Architecture!');
    expect(tokens).toContain('sync');
    expect(tokens).toContain('alice');
    expect(tokens).toContain('frontend');
    expect(tokens).toContain('architecture');
    expect(tokens).not.toContain('with');
    expect(tokens).not.toContain('on');
    expect(tokens).not.toContain('the');
  });

  it('calculates title similarity accurately for identical and related titles', () => {
    expect(typeof calculateTitleSimilarity).toBe('function');
    const scoreExact = calculateTitleSimilarity('Sprint 42 Planning', 'Sprint 42 Planning');
    expect(scoreExact).toBe(1.0);

    const scoreSimilar = calculateTitleSimilarity('Sprint 42 Planning Meeting', 'Sprint 42 Planning Review');
    expect(scoreSimilar).toBeGreaterThan(0.5);

    const scoreUnrelated = calculateTitleSimilarity('Dentist Appointment', 'Sprint 42 Planning');
    expect(scoreUnrelated).toBe(0);
  });

  it('computes tag scores with boosts from title similarity, keywords, and co-occurrence', () => {
    expect(typeof computeTagScores).toBe('function');
    const mockManifest = [
      {
        id: 'note_1',
        title: 'Weekly Leadership Alignment',
        group_tags: ['Leadership'],
        major_topic_tags: ['Strategy'],
        topic_tags: ['Alice', 'Bob']
      },
      {
        id: 'note_2',
        title: 'Front-End Architecture Discussion',
        group_tags: ['Engineering'],
        major_topic_tags: ['Architecture'],
        topic_tags: ['Charlie']
      }
    ];

    // Case 1: Title matches note_2 title -> 'Architecture' and 'Engineering' should score highest
    const scores = computeTagScores({
      type: 'major',
      candidates: ['Architecture', 'Strategy', 'Marketing'],
      title: 'Front-End Architecture Sync',
      selectedTags: [],
      associatedTags: new Set(),
      manifest: mockManifest
    });

    expect(scores['Architecture']).toBeGreaterThan(scores['Marketing'] || 0);
    expect(scores['Architecture']).toBeGreaterThan(scores['Strategy'] || 0);

    // Case 2: Selected group is 'Leadership' -> co-occurrence should boost 'Strategy'
    const coOccurScores = computeTagScores({
      type: 'major',
      candidates: ['Architecture', 'Strategy', 'Marketing'],
      title: '',
      selectedTags: ['Leadership'],
      associatedTags: new Set(),
      manifest: mockManifest
    });

    expect(coOccurScores['Strategy']).toBeGreaterThan(coOccurScores['Marketing'] || 0);
  });

  it('defaults to empty group tags for call blocks in openPlannerEventModal', () => {
    const plannerCode = fs.readFileSync(path.resolve(__dirname, '../../src/modules/planner/eventModalStart.ts'), 'utf8');

    // Extract the initialGroupTags logic from the event dialog
    const match = plannerCode.match(/let initialGroupTags = event\.group_tags && event\.group_tags\.length[\s\S]*?;/);
    expect(match).toBeTruthy();
    const snippet = match[0];
    
    // It should NOT contain 'Calls' as fallback
    expect(snippet).not.toContain("'Calls'");
  });

  it('ranks tag suggestions and applies matching-highlight when typing in planner title', () => {
    const titleInput = document.createElement('input');
    titleInput.id = 'pe-title';
    titleInput.value = 'Front-End Architecture Review';
    document.body.appendChild(titleInput);
    registerContainerElement('pe-title', titleInput);

    const majorContainer = document.createElement('div');
    majorContainer.id = 'pe-major-tags';
    document.body.appendChild(majorContainer);
    registerContainerElement('pe-major-tags', majorContainer);

    const mockManifest = [
      {
        id: 'n1',
        title: 'Front-End Architecture Guidelines',
        group_tags: ['Engineering'],
        major_topic_tags: ['Architecture'],
        topic_tags: ['Devs']
      },
      {
        id: 'n2',
        title: 'Marketing Budget',
        group_tags: ['Finance'],
        major_topic_tags: ['Marketing'],
        topic_tags: ['Sales']
      }
    ];
    setManifest(mockManifest);

    populateTagEditor('pe-major-tags', [], 'major');
    const input = majorContainer.querySelector('input.tag-add');
    expect(input).toBeTruthy();

    input.focus();
    const dropdown = document.querySelector('.tag-suggest-dropdown');
    expect(dropdown).toBeTruthy();

    // Check that chips are rendered
    const chips = dropdown.querySelectorAll('.tag-suggest-chip');
    expect(chips.length).toBeGreaterThan(0);

    const archChip = Array.from(chips).find(c => c.textContent.includes('Architecture'));
    expect(archChip).toBeTruthy();
    expect(archChip.className).toContain('matching-highlight');
  });
});
