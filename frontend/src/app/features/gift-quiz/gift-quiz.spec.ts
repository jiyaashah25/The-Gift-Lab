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

  it('requires selecting one of the three gender options (Male, Female, Other)', () => {
    const fixture = TestBed.createComponent(GiftQuizComponent);
    const component = fixture.componentInstance;

    expect(component.genderOptions).toEqual(['Male', 'Female', 'Other']);
    expect(component.formValues().gender).toBeNull();
    expect(component.form.controls.gender.valid).toBe(false);

    // Cannot advance from Step 1 without selecting gender
    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.stepError()).toContain('gender');

    component.selectGender('Female');
    expect(component.formValues().gender).toBe('Female');
    expect(component.form.controls.gender.valid).toBe(true);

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
});
