export const SUS_QUESTIONS = [
  'このシステムを頻繁に使いたいと思う',
  'このシステムは不必要的に複雑だと感じた',
  'このシステムは使いやすいと感じた',
  'このシステムを使うには技術的な支援が必要だと感じた',
  'このシステムの機能はよくまとまっていると感じた',
  'このシステムには一貫性がないと感じた',
  'このシステムはすぐに使いこなせると感じた',
  'このシステムは非常に扱いにくいと感じた',
  'このシステムを自信を持って使えると感じた',
  'このシステムを使うには多くのことを学ぶ必要があると感じた',
] as const;

/**
 * SUS の標準採点。奇数項目は answer-1、偶数項目は 5-answer。
 * 10 問すべて 1〜5 の整数であることを要求する。
 */
export function calculateSusScore(answers: readonly number[]): number {
  if (answers.length !== 10) {
    throw new Error('SUS は10問すべてに回答してください');
  }
  let total = 0;
  answers.forEach((answer, index) => {
    if (!Number.isInteger(answer) || answer < 1 || answer > 5) {
      throw new Error('SUS の回答は1〜5で指定してください');
    }
    total += index % 2 === 0 ? answer - 1 : 5 - answer;
  });
  return Math.round(total * 2.5 * 10) / 10;
}

export function isSusAnswers(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 10 &&
    value.every(
      (answer) =>
        typeof answer === 'number' &&
        Number.isInteger(answer) &&
        answer >= 1 &&
        answer <= 5,
    )
  );
}
