// the subjects whose cards have voice files in storage (the bucket "cards-audio")
export const AUDIO = ['isa', 'fin', 'money', 'cost', 'prog'];
// the topics of a subject that have their files so far (a subject not here has them all). Only these cards are offered
const READY = {};
export const voiced = (sub, cards) => READY[sub] ? cards.filter(c => READY[sub].includes(c.t)) : cards;
