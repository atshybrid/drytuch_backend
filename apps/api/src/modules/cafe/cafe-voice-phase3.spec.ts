import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractCafeVoiceIntent } from './cafe-voice-intent.util';
import { CafeVoiceEngineService } from './cafe-voice-engine.service';
import { CafeVoiceCommandAction } from './dto/cafe-voice.dto';
import { isOrdinalNthChoice, splitVoiceOrderItems } from './cafe-voice-phrase.util';

describe('cafe-voice-intent', () => {
  it('1 ADD from transcript', () => {
    const r = extractCafeVoiceIntent('2 Idli');
    assert.equal(r.ignored, false);
    assert.equal(r.action, CafeVoiceCommandAction.ADD_ITEM);
    assert.equal(r.spokenName, 'idli');
    assert.equal(r.quantity, 2);
  });

  it('2 REMOVE', () => {
    const r = extractCafeVoiceIntent('Tea తీసేయి');
    assert.equal(r.action, CafeVoiceCommandAction.REMOVE_ITEM);
    assert.ok(r.spokenName?.includes('tea'));
  });

  it('3 UPDATE', () => {
    const r = extractCafeVoiceIntent('Idli quantity 3 చేయి');
    assert.equal(r.action, CafeVoiceCommandAction.UPDATE_QUANTITY);
    assert.equal(r.quantity, 3);
  });

  it('4 CLEAR cart', () => {
    const r = extractCafeVoiceIntent('clear cart');
    assert.equal(r.action, CafeVoiceCommandAction.CLEAR_CART);
  });

  it('5 UNDO', () => {
    const r = extractCafeVoiceIntent('undo');
    assert.equal(r.action, CafeVoiceCommandAction.UNDO);
  });

  it('6 ambiguity ordinal first', () => {
    const r = extractCafeVoiceIntent('first one', { hasPendingCandidates: true });
    assert.equal(r.ordinalChoice, 1);
  });

  it('7 second candidate phrase', () => {
    assert.equal(isOrdinalNthChoice('second one'), 2);
    const r = extractCafeVoiceIntent('రెండోది', { hasPendingCandidates: true });
    assert.equal(r.ordinalChoice, 2);
  });

  it('8 irrelevant speech ignored', () => {
    const r = extractCafeVoiceIntent('రేపు ఎక్కడికి వెళ్తావు');
    assert.equal(r.ignored, true);
  });

  it('9 engine extract duplicate-safe shape', () => {
    const engine = new CafeVoiceEngineService({ get: () => undefined } as any);
    const a = engine.extractIntent('2 Idli');
    const b = engine.extractIntent('2 Idli');
    assert.deepEqual(a, b);
  });

  it('10 invalid empty ignored', () => {
    const r = extractCafeVoiceIntent('  ');
    assert.equal(r.ignored, true);
  });

  it('11 implied add ఇంకో', () => {
    const r = extractCafeVoiceIntent('\u0C07\u0C02\u0C15\u0C4B Tea');
    assert.equal(r.action, CafeVoiceCommandAction.ADD_ITEM);
    assert.ok(r.spokenName?.includes('tea'));
  });

  it('12 correction Dosa 2 కాదు 3', () => {
    const r = extractCafeVoiceIntent('Dosa 2 \u0C15\u0C3E\u0C26\u0C41 3');
    assert.equal(r.action, CafeVoiceCommandAction.UPDATE_QUANTITY);
    assert.equal(r.quantity, 3);
  });

  it('13 multi-item phrase splits', () => {
    const parts = splitVoiceOrderItems('2 idli 1 vada');
    assert.equal(parts.length, 2);
    assert.equal(parts[0].quantity, 2);
    assert.equal(parts[0].productText, 'idli');
    assert.equal(parts[1].quantity, 1);
    assert.equal(parts[1].productText, 'vada');
  });

  it('13b Telugu qty multi-item splits', () => {
    const parts = splitVoiceOrderItems('రెండు ఇడ్లీ ఒక వడ');
    assert.equal(parts.length, 2);
    assert.equal(parts[0].quantity, 2);
    assert.equal(parts[1].quantity, 1);
  });

  it('14 plain add is not remove/update', () => {
    const r = extractCafeVoiceIntent('2 idli 1 vada');
    assert.equal(r.action, CafeVoiceCommandAction.ADD_ITEM);
    assert.notEqual(r.action, CafeVoiceCommandAction.REMOVE_ITEM);
    assert.notEqual(r.action, CafeVoiceCommandAction.UPDATE_QUANTITY);
  });
});
