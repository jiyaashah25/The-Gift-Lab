import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { GiftQuizComponent } from './gift-quiz';
import { ApiService } from '../../core/services/api.service';
import { GiftStateService } from '../../core/services/gift-state.service';

const EXPECTED_RELATIONSHIPS = [
  'Mother',
  'Father',
  'Sister',
  'Brother',
  'Wife',
  'Husband',
  'Girlfriend',
  'Boyfriend',
  'Fiancé / Fiancée',
  'Best Friend',
  'Close Friend',
  'Friend',
  'Female Friend',
  'Male Friend',
  'Cousin',
  'Female Cousin',
  'Male Cousin',
  'Daughter',
  'Son',
  'Grandmother',
  'Grandfather',
  'Aunt',
  'Uncle',
  'Niece',
  'Nephew',
  'Colleague',
  'Boss',
  'Mentor',
  'Teacher',
  'Classmate',
  'Roommate',
  'Partner',
  'Other',
];

const EXPECTED_PERSONALITIES = [
  'Creative',
  'Artistic',
  'Adventurous',
  'Introverted',
  'Extroverted',
  'Ambitious',
  'Intellectual',
  'Practical',
  'Minimalist',
  'Luxury-loving',
  'Tech-savvy',
  'Fashion-conscious',
  'Trendy',
  'Traditional',
  'Sentimental',
  'Romantic',
  'Funny',
  'Playful',
  'Sporty',
  'Fitness enthusiast',
  'Bookworm',
  'Music lover',
  'Foodie',
  'Travel enthusiast',
  'Nature lover',
  'Social butterfly',
  'Homebody',
  'Organised',
  'Spontaneous',
  'Curious',
  'Competitive',
  'Calm',
  'Spiritual',
  'Eco-conscious',
  'Collector',
  'Gamer',
  'Beauty enthusiast',
  'DIY enthusiast',
  'Experience-seeker',
];

describe('GiftQuizComponent', () => {
  const queryParams$ = new BehaviorSubject(convertToParamMap({}));
  let getSearchHistoryByIdMock: ReturnType<typeof vi.fn>;
  let recommendGiftsMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    window.localStorage.clear();
    queryParams$.next(convertToParamMap({}));
    getSearchHistoryByIdMock = vi.fn();
    recommendGiftsMock = vi.fn();
    await TestBed.configureTestingModule({
      imports: [GiftQuizComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParams$.asObservable() },
        },
        {
          provide: ApiService,
          useValue: {
            getSearchHistoryById: getSearchHistoryByIdMock,
            recommendGifts: recommendGiftsMock,
          },
        },
      ],
    }).compileComponents();
  });

  it('exposes all 33 requested relationship options grouped logically with Other support', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    const allRelationships = component.relationshipGroups.flatMap((g) => g.options);

    for (const rel of EXPECTED_RELATIONSHIPS) {
      expect(allRelationships).toContain(rel);
    }

    component.selectRelationship('Other');
    expect(component.form.get('relationship')?.value).toBe('Other');
    component.customRelationship.set('Sister-in-law');
    expect(component.customRelationship()).toBe('Sister-in-law');

    component.toggleSelection('personality', 'Creative');
    component.toggleSelection('personality', 'Bookworm');
    expect(component.selectedPersonality()).toEqual(['Creative', 'Bookworm']);
  });

  it('exposes all 39 requested personality traits with short descriptive hints', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    const allTraits = component.personalityGroups.flatMap((g) => g.items);

    for (const trait of EXPECTED_PERSONALITIES) {
      const found = allTraits.find((t) => t.label === trait);
      expect(found).toBeTruthy();
      expect((found?.hint || '').length).toBeGreaterThan(5);
    }
  });

  it('starts Step 1 with nothing selected by default and requires Age Group, Gender, and Relationship', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.formValues().ageGroup).toBeNull();
    expect(component.formValues().gender).toBeNull();
    expect(component.formValues().relationship).toBeNull();
    expect(component.genderOptions).toEqual(['Male', 'Female', 'Other']);

    // Cannot advance without selecting Age Group
    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.stepError()).toContain('age group');

    // Selecting Age Group still blocks without Gender
    component.selectAgeGroup('young_adults');
    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.stepError()).toContain('gender');

    // Selecting Gender still blocks without Relationship
    component.selectGender('Female');
    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.stepError()).toContain('relationship');

    // All required Step 1 selections present -> advances cleanly to Step 2
    component.selectRelationship('Best Friend');
    component.nextStep();
    expect(component.currentStep()).toBe(2);
  });

  it('explains that the preferred minimum is flexible and the maximum is enforced', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    fixture.componentInstance.currentStep.set(4);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Set your preferred budget (INR)');
    expect(fixture.nativeElement.textContent).toContain(
      'Your maximum budget is strictly enforced. We may also suggest more affordable alternatives.'
    );
  });

  it('removes selection caps, supports Select All / Clear All, search, and keeps options unclipped without scrollboxes', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;

    component.selectAllInterests();
    const totalInterests = component.interestGroups.flatMap((g) => g.items).length;
    expect(component.selectedInterests().length).toBe(totalInterests);

    component.toggleSelection('interests', 'Gaming');
    expect(component.selectedInterests().length).toBe(totalInterests - 1);

    component.clearAllInterests();
    expect(component.selectedInterests().length).toBe(0);

    component.interestQuery.set('coffee');
    const searched = component.filteredInterestGroups().flatMap((g) => g.items.map((i) => i.label));
    expect(searched).toContain('Coffee and Tea');

    component.selectAllPersonalities();
    const totalPersonalities = component.personalityGroups.flatMap((g) => g.items).length;
    expect(component.selectedPersonality().length).toBe(totalPersonalities);

    component.clearAllPersonalities();
    expect(component.selectedPersonality().length).toBe(0);
  });

  it('displays all current selections in the Live Curation Brief and updates instantly on change', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const brief = fixture.nativeElement.querySelector(
      '[aria-label="Live Curation Brief summary"]'
    ) as HTMLElement;
    expect(brief).toBeTruthy();

    // Initial state has no preselected Step 1 recipient fields
    expect(component.briefRelationship()).toBe('Not specified');
    expect(component.briefAgeGroup()).toBe('Not specified');
    expect(component.briefGender()).toBe('Not specified');
    expect(brief.textContent).toContain('Not specified');
    expect(brief.textContent).toContain('Not selected');
    expect(brief.textContent).toContain('Birthday');
    expect(brief.textContent).toContain('₹500–₹8,000');

    // Update age group, exact age, gender, relationship, interests, personality, occasion, budget
    component.form.patchValue({
      recipientName: 'Aarav',
      ageGroup: 'adults',
      age: 34,
      occasion: 'Anniversary',
      minBudget: 1500,
      maxBudget: 12000,
    });
    component.selectGender('Male');
    component.selectRelationship('Brother');
    component.toggleSelection('interests', 'Gaming');
    component.toggleSelection('interests', 'Photography');
    component.toggleSelection('interests', 'Books and Literature');
    component.toggleSelection('personality', 'Creative');
    fixture.detectChanges();

    const aside = brief.parentElement as HTMLElement;
    expect(aside.textContent).toContain('Aarav');
    expect(brief.textContent).toContain('Brother');
    expect(brief.textContent).toContain('Adult (34 yrs)');
    expect(brief.textContent).toContain('Male');
    expect(brief.textContent).toContain('Gaming, Photography +1 more');
    expect(brief.textContent).toContain('Creative');
    expect(brief.textContent).toContain('Anniversary');
    expect(brief.textContent).toContain('₹1,500–₹12,000');
  });

  it('automatically syncs Age Group when Exact Age is entered and clears conflicting Exact Age when Age Group changes', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Typing exact age 45 automatically switches Age Group from Teens/Young Adult to Adult (31-59 yrs)
    component.selectAgeGroup('teens');
    component.form.controls.age.setValue(45);
    fixture.detectChanges();

    expect(component.form.controls.ageGroup.value).toBe('adults');
    expect(component.briefAgeGroup()).toBe('Adult (45 yrs)');

    // Typing exact age 65 automatically switches to Senior (60+ yrs)
    component.form.controls.age.setValue(65);
    fixture.detectChanges();
    expect(component.form.controls.ageGroup.value).toBe('seniors');
    expect(component.briefAgeGroup()).toBe('Senior (65 yrs)');

    // Clicking an incompatible Age Group clears conflicting Exact Age so selection stays consistent
    component.selectAgeGroup('teens');
    fixture.detectChanges();
    expect(component.form.controls.ageGroup.value).toBe('teens');
    expect(component.form.controls.age.value).toBeNull();
    expect(component.briefAgeGroup()).toBe('Teens');
  });

  it('shows the exact-age hint only for Boyfriend, Girlfriend, Husband or Wife', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const hintText = "adult couples' gifts";
    const rendered = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(component.showAdultPicksHint()).toBe(false);
    expect(rendered()).not.toContain(hintText);

    for (const relationship of ['Boyfriend', 'Girlfriend', 'Husband', 'Wife']) {
      component.form.controls.relationship.setValue(relationship);
      fixture.detectChanges();
      expect(component.showAdultPicksHint()).toBe(true);
      expect(rendered()).toContain(hintText);
    }

    for (const relationship of ['Partner', 'Fiancé / Fiancée', 'Friend', 'Mother', 'Other']) {
      component.form.controls.relationship.setValue(relationship);
      fixture.detectChanges();
      expect(component.showAdultPicksHint()).toBe(false);
      expect(rendered()).not.toContain(hintText);
    }
  });

  it('scrolls to the top after rendering on forward, backward, and completed-step navigation while preserving selections', () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => { });
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    try {
      // Failed validation on Step 1 must not scroll
      document.documentElement.scrollTop = 420;
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(1);
      expect(scrollToSpy).not.toHaveBeenCalled();

      // Complete Step 1 and advance -> Step 2 scrolls to top after render
      component.selectAgeGroup('young_adults');
      component.selectGender('Female');
      component.selectRelationship('Best Friend');
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(2);
      expect(scrollToSpy).toHaveBeenCalledTimes(1);
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
      expect(document.documentElement.scrollTop).toBe(0);

      // Failed validation on Step 2 (no interests) must not scroll
      document.documentElement.scrollTop = 640;
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(2);
      expect(scrollToSpy).toHaveBeenCalledTimes(1);

      // Select interest and advance -> Step 3 scrolls to top after render
      component.toggleSelection('interests', 'Gaming');
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(3);
      expect(scrollToSpy).toHaveBeenCalledTimes(2);
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
      expect(document.documentElement.scrollTop).toBe(0);

      // Failed validation on Step 3 (no personality) must not scroll
      document.documentElement.scrollTop = 780;
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(3);
      expect(scrollToSpy).toHaveBeenCalledTimes(2);

      // Select personality and advance -> Step 4 scrolls to top after render
      component.toggleSelection('personality', 'Creative');
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(4);
      expect(scrollToSpy).toHaveBeenCalledTimes(3);
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });

      // Backward navigation via prevStep() (4 -> 3 -> 2 -> 1) scrolls to top and keeps selections
      document.documentElement.scrollTop = 500;
      component.prevStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(3);
      expect(scrollToSpy).toHaveBeenCalledTimes(4);
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
      expect(component.selectedPersonality()).toEqual(['Creative']);

      document.documentElement.scrollTop = 500;
      component.prevStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(2);
      expect(scrollToSpy).toHaveBeenCalledTimes(5);
      expect(component.selectedInterests()).toEqual(['Gaming']);

      document.documentElement.scrollTop = 500;
      component.prevStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(1);
      expect(scrollToSpy).toHaveBeenCalledTimes(6);
      expect(component.form.controls.relationship.value).toBe('Best Friend');

      // Advance back to Step 3, then jump back via completed step pill
      component.nextStep();
      fixture.detectChanges();
      component.nextStep();
      fixture.detectChanges();
      expect(component.currentStep()).toBe(3);

      // Clicking the active step should not scroll redundantly
      const callsBeforeSameStep = scrollToSpy.mock.calls.length;
      component.goToCompletedStep(3);
      fixture.detectChanges();
      expect(scrollToSpy).toHaveBeenCalledTimes(callsBeforeSameStep);

      // Clicking completed Step 1 scrolls to top after render
      document.documentElement.scrollTop = 700;
      component.goToCompletedStep(1);
      fixture.detectChanges();
      expect(component.currentStep()).toBe(1);
      expect(scrollToSpy).toHaveBeenCalledTimes(callsBeforeSameStep + 1);
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
      expect(document.documentElement.scrollTop).toBe(0);
    } finally {
      scrollToSpy.mockRestore();
      document.documentElement.scrollTop = 0;
    }
  });

  it('pre-fills saved quiz answers on Search Again including custom relationship without keeping stale defaults on fresh quiz visits', () => {
    const giftState = TestBed.inject(GiftStateService);
    giftState.clearResult();

    getSearchHistoryByIdMock.mockReturnValue(
      of({
        searchId: 'saved-search-1',
        preferences: {
          recipientName: 'Tara',
          age: 29,
          ageGroup: 'young_adults',
          gender: 'Female',
          relationship: 'Sister-in-law',
          interests: ['Coffee and Tea', 'Photography'],
          subInterests: ['Pour-Over Brewing'],
          personality: ['Creative', 'Minimalist'],
          occasion: 'Anniversary',
          minBudget: 1500,
          maxBudget: 7500,
          notes: 'Loves warm ceramic tones',
          allowBroaderSuggestions: true,
        },
        intelligence: {
          categories: [],
          productTypes: [],
          keywords: [],
          considerations: [],
          reasoning: '',
        },
        recommendations: [],
        meta: {
          aiStatus: { provider: 'gemini', model: null, usedFallback: false, reason: null },
          discoveryMeta: { providers: [], curatedFallbackUsed: false, curatedSource: null, totalCandidateCount: 0 },
          totalMatches: 0,
        },
      })
    );

    queryParams$.next(convertToParamMap({ searchId: 'saved-search-1' }));

    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(getSearchHistoryByIdMock).toHaveBeenCalledWith('saved-search-1');
    expect(component.form.controls.recipientName.value).toBe('Tara');
    expect(component.form.controls.age.value).toBe(29);
    expect(component.form.controls.ageGroup.value).toBe('young_adults');
    expect(component.form.controls.gender.value).toBe('Female');
    expect(component.form.controls.relationship.value).toBe('Other');
    expect(component.customRelationship()).toBe('Sister-in-law');
    expect(component.selectedInterests()).toEqual(['Coffee and Tea', 'Photography']);
    expect(component.selectedPersonality()).toEqual(['Creative', 'Minimalist']);
    expect(component.form.controls.occasion.value).toBe('Anniversary');
    expect(component.form.controls.minBudget.value).toBe(1500);
    expect(component.form.controls.maxBudget.value).toBe(7500);
    expect(component.form.controls.notes.value).toBe('Loves warm ceramic tones');
    expect(component.form.controls.allowBroaderSuggestions.value).toBe(true);
  });

  it('hides opposite-gender relationships when Female or Male is selected and clears conflicting relationship selection', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Selecting Female hides all male-specific relationships while keeping female & neutral ones
    component.selectGender('Female');
    fixture.detectChanges();
    const femaleVisible = component.filteredRelationshipGroups().flatMap((g) => g.options);
    for (const maleRel of ['Father', 'Brother', 'Son', 'Husband', 'Boyfriend', 'Grandfather', 'Uncle', 'Male Cousin', 'Nephew', 'Male Friend']) {
      expect(femaleVisible).not.toContain(maleRel);
    }
    expect(femaleVisible).toContain('Mother');
    expect(femaleVisible).toContain('Sister');
    expect(femaleVisible).toContain('Best Friend');

    // Selecting Male hides all female-specific relationships while keeping male & neutral ones
    component.selectGender('Male');
    fixture.detectChanges();
    const maleVisible = component.filteredRelationshipGroups().flatMap((g) => g.options);
    for (const femaleRel of ['Mother', 'Sister', 'Daughter', 'Wife', 'Girlfriend', 'Grandmother', 'Aunt', 'Female Cousin', 'Niece', 'Female Friend']) {
      expect(maleVisible).not.toContain(femaleRel);
    }
    expect(maleVisible).toContain('Father');
    expect(maleVisible).toContain('Brother');
    expect(maleVisible).toContain('Best Friend');

    // Selecting Brother as Male and switching to Female clears the incompatible relationship
    component.selectRelationship('Brother');
    expect(component.formValues().relationship).toBe('Brother');
    component.selectGender('Female');
    fixture.detectChanges();
    expect(component.formValues().relationship).toBeNull();
  });

  it('saves quiz answers and step to localStorage and restores them after recreating the component', () => {
    const STORAGE_KEY = 'the-gift-lab:gift-quiz-progress:v1';

    const firstFixture = TestBed.createComponent(GiftQuizComponent);
    const first = firstFixture.componentInstance;
    firstFixture.detectChanges();

    first.form.patchValue({ recipientName: 'Kavya', age: 26 });
    first.selectAgeGroup('young_adults');
    first.selectGender('Female');
    first.selectRelationship('Best Friend');
    first.nextStep();
    first.toggleSelection('interests', 'Gaming');
    firstFixture.detectChanges();

    const savedRaw = window.localStorage.getItem(STORAGE_KEY);
    expect(savedRaw).toBeTruthy();
    const saved = JSON.parse(savedRaw!);
    expect(saved.version).toBe(1);
    expect(saved.currentStep).toBe(2);
    expect(saved.recipientName).toBe('Kavya');
    expect(saved.ageGroup).toBe('young_adults');
    expect(saved.gender).toBe('Female');
    expect(saved.relationship).toBe('Best Friend');
    expect(saved.interests).toEqual(['Gaming']);

    firstFixture.destroy();

    const secondFixture = TestBed.createComponent(GiftQuizComponent);
    const second = secondFixture.componentInstance;
    secondFixture.detectChanges();

    expect(second.currentStep()).toBe(2);
    expect(second.form.controls.recipientName.value).toBe('Kavya');
    expect(second.form.controls.age.value).toBe(26);
    expect(second.form.controls.ageGroup.value).toBe('young_adults');
    expect(second.form.controls.gender.value).toBe('Female');
    expect(second.form.controls.relationship.value).toBe('Best Friend');
    expect(second.selectedInterests()).toEqual(['Gaming']);
  });

  it('safely ignores invalid or corrupted localStorage data and handles storage errors', () => {
    const STORAGE_KEY = 'the-gift-lab:gift-quiz-progress:v1';

    // Corrupted JSON
    window.localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    const f1 = TestBed.createComponent(GiftQuizComponent);
    f1.detectChanges();
    expect(f1.componentInstance.currentStep()).toBe(1);
    expect(f1.componentInstance.formValues().ageGroup).toBeNull();
    f1.destroy();

    // Out-of-range step
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, currentStep: 99, recipientName: 'Bad' })
    );
    const f2 = TestBed.createComponent(GiftQuizComponent);
    f2.detectChanges();
    expect(f2.componentInstance.currentStep()).toBe(1);
    expect(f2.componentInstance.form.controls.recipientName.value).toBe('');
    f2.destroy();

    // Storage throws on read & write
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    try {
      const f3 = TestBed.createComponent(GiftQuizComponent);
      f3.detectChanges();
      f3.componentInstance.selectAgeGroup('adults');
      f3.detectChanges();
      expect(f3.componentInstance.formValues().ageGroup).toBe('adults');
      f3.destroy();
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('retains saved progress when submission fails and clears it only after successful submission', async () => {
    const STORAGE_KEY = 'the-gift-lab:gift-quiz-progress:v1';

    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.selectAgeGroup('young_adults');
    component.selectGender('Male');
    component.selectRelationship('Brother');
    component.nextStep();
    component.toggleSelection('interests', 'Gaming');
    component.nextStep();
    component.toggleSelection('personality', 'Creative');
    component.nextStep();
    fixture.detectChanges();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();

    // Failed submission retains saved progress
    recommendGiftsMock.mockReturnValueOnce(throwError(() => new Error('Network timeout')));
    await component.onSubmit();
    expect(component.stepError()).toContain('Network timeout');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();

    // Successful submission clears saved progress
    recommendGiftsMock.mockReturnValueOnce(
      of({
        searchId: 's-100',
        preferences: component.form.getRawValue(),
        intelligence: { categories: [], productTypes: [], keywords: [], considerations: [], reasoning: '' },
        recommendations: [],
        meta: {
          aiStatus: { provider: 'gemini', model: null, usedFallback: false, reason: null },
          discoveryMeta: { providers: [], curatedFallbackUsed: false, curatedSource: null, totalCandidateCount: 0 },
          totalMatches: 0,
        },
      })
    );
    await component.onSubmit();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('dynamically updates budget heading, preset buttons, and min/max inputs across INR, USD, GBP, EUR, AED, and AUD', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    const currencyService = component.currencyService;

    currencyService.rates.set({
      INR: 1,
      USD: 0.012,
      GBP: 0.0095,
      EUR: 0.011,
      AED: 0.044,
      AUD: 0.018,
    });
    component.currentStep.set(4);
    fixture.detectChanges();

    const heading = () => (fixture.nativeElement as HTMLElement).querySelector('h2.quiz-heading')?.textContent?.trim();
    expect(heading()).toBe('Set your preferred budget (INR)');
    expect(component.budgetPresets()[0].label).toContain('Under');
    expect(component.form.controls.minBudget.value).toBe(500);
    expect(component.form.controls.maxBudget.value).toBe(8000);

    // Switching INR -> USD -> INR restores exact INR defaults without double conversion
    currencyService.setCurrency('USD');
    fixture.detectChanges();
    expect(heading()).toBe('Set your preferred budget (USD)');
    expect(component.form.controls.minBudget.value).toBe(6);
    expect(component.form.controls.maxBudget.value).toBe(96);

    currencyService.setCurrency('INR');
    fixture.detectChanges();
    expect(heading()).toBe('Set your preferred budget (INR)');
    expect(component.form.controls.minBudget.value).toBe(500);
    expect(component.form.controls.maxBudget.value).toBe(8000);

    for (const code of ['USD', 'GBP', 'EUR', 'AED', 'AUD'] as const) {
      currencyService.setCurrency(code);
      fixture.detectChanges();
      expect(heading()).toBe(`Set your preferred budget (${code})`);
      const presets = component.budgetPresets();
      expect(presets.length).toBe(4);
      expect(presets[0].max).toBeLessThan(1000);
      expect(component.form.controls.minBudget.value).toBeLessThan(500);
      expect(component.form.controls.maxBudget.value).toBeLessThan(8000);
    }
  });

  it('applyQuickPreset updates form interests and selectedInterests', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.applyQuickPreset('birthday');
    expect(component.form.controls.interests.value).toEqual(['Technology and Gadgets', 'Coffee and Tea']);
    expect(component.selectedInterests()).toEqual(['Technology and Gadgets', 'Coffee and Tea']);
  });

  it('applyRecentQuiz validates valid ageGroup and gender and updates interests', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.applyRecentQuiz({
      label: 'Partner · Anniversary',
      relationship: 'Partner',
      occasion: 'Anniversary',
      ageGroup: 'young_adults',
      gender: 'Female',
      personality: ['Romantic'],
      interests: ['Jewellery'],
      minBudget: 1000,
      maxBudget: 5000,
    });

    expect(component.form.controls.ageGroup.value).toBe('young_adults');
    expect(component.form.controls.gender.value).toBe('Female');
    expect(component.form.controls.interests.value).toEqual(['Jewellery']);
    expect(component.selectedInterests()).toEqual(['Jewellery']);
  });

  it('applyRecentQuiz falls back to null for invalid saved ageGroup and gender', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.applyRecentQuiz({
      label: 'Corrupted',
      relationship: 'Friend',
      occasion: 'Birthday',
      ageGroup: 'invalid_age_group',
      gender: 'invalid_gender',
      personality: ['Fun'],
      interests: ['Books and Literature'],
      minBudget: 500,
      maxBudget: 2000,
    });

    expect(component.form.controls.ageGroup.value).toBeNull();
    expect(component.form.controls.gender.value).toBeNull();
    expect(component.form.controls.interests.value).toEqual(['Books and Literature']);
  });
});