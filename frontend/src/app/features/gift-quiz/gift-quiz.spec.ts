import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { GiftQuizComponent } from './gift-quiz';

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
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GiftQuizComponent],
      providers: [provideRouter([]), provideHttpClient()],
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
});
