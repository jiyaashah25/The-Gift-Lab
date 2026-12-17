import test from 'node:test';
import assert from 'node:assert/strict';
import { matchProductToSingleInterest } from '../src/services/matching/matchingEngine.js';

const personalisedDogCollar = {
    title: 'Personalised Xplorers Dog Collar',
    description: 'Name-engraved walk gear for dogs',
    category: 'Pet Care',
    interests: ['personalised gifts', 'pets'],
};

test('a pet-care product does not match a non-pet interest, even when it is tagged personalised', () => {
    assert.equal(matchProductToSingleInterest(personalisedDogCollar, 'Personalised Gifts'), 0);
    assert.equal(matchProductToSingleInterest(personalisedDogCollar, 'Photography'), 0);
});

test('a pet-care product still matches the pets interest', () => {
    assert.equal(matchProductToSingleInterest(personalisedDogCollar, 'Pets'), 1);
});