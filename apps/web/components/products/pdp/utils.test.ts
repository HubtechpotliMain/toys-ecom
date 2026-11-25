import { describe, expect, it } from 'vitest';
import { splitLead } from './utils';

describe('splitLead', () => {
  it('splits on an en dash, a hyphen or a colon lead-in', () => {
    expect(splitLead('Great for Siblings – Kids can work together')).toEqual(['Great for Siblings', 'Kids can work together']);
    expect(splitLead('Easy to start: One push sets it moving')).toEqual(['Easy to start', 'One push sets it moving']);
    expect(splitLead('Light & Music - Plays tunes')).toEqual(['Light & Music', 'Plays tunes']);
  });

  it('leaves plain sentences whole', () => {
    expect(splitLead('Encourages creative thinking')).toEqual(['Encourages creative thinking', null]);
    // A colon deep inside a sentence is not a lead-in.
    const long = 'A long sentence that keeps going well past sixty characters before a note: like this';
    expect(splitLead(long)).toEqual([long, null]);
  });
});
