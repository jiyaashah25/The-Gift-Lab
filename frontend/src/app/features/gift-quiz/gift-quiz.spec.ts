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

    component.toggleSelection('personality', 'Creative', 6);
    component.toggleSelection('personality', 'Bookworm', 6);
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
});
