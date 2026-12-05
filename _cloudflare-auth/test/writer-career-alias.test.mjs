import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchCareerFallback, parseSherdogCareerProfile } from '../functions/_writer-career-fallback.mjs';

const sourceUrl = 'https://www.sherdog.com/fighter/Matthieu-Letho-Duclos-350789';
const bouts = [
  ['win','Luis Felipe Dias','Sep / 05 / 2026','KO (Punches)'],
  ['win','Ilian Bouafia','Apr / 11 / 2026','TKO (Leg Injury)'],
  ['win','Moacir Rocha','Nov / 07 / 2025','KO (Knee and Punch)'],
  ['win','Thiago Hayne','Apr / 25 / 2025','KO (Knee and Punch)'],
  ['win','Daichi Henry Mikami','Jan / 10 / 2025','Decision (Unanimous)'],
  ['loss','Marco Tulio','Aug / 27 / 2024','TKO'],
  ['win','Alexis Fontes','Feb / 10 / 2024','TKO'],
  ['win','Geison Santana Moreno','Jun / 17 / 2023','TKO'],
  ['win','Tobiasz Lewandowski','Jan / 22 / 2023','TKO'],
  ['win','Giorgi Egnatashvili','Oct / 15 / 2022','TKO'],
  ['loss','Youcef Ouabbas','May / 06 / 2022','TKO'],
  ['win','Mathias Rieucros','Mar / 20 / 2022','TKO'],
  ['win','Louis Laurent','Jul / 10 / 2021','Decision'],
  ['loss','Wissame Akhmouch','Oct / 19 / 2019','Submission']
];

function fixture({name='Matthieu Letho Duclos',dob='Apr 4, 1995'} = {}) {
  return `<h1>${name}</h1>
    <p>AGE 31 / ${dob} HEIGHT 6'3" / 190.5 cm WEIGHT 185 lbs</p>
    <p>Wins 11 KO / TKO 9 SUBMISSIONS 0 DECISIONS 2 Losses 3</p>
    <h2>FIGHT HISTORY - PRO</h2><table>${bouts.map(([result,opponent,date,method]) =>
      `<tr><td>${result}</td><td>${opponent}</td><td>${date}</td><td>${method}</td><td>1</td><td>4:35</td></tr>`
    ).join('')}</table>`;
}

async function lookup(expected, html=fixture()) {
  const requests=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async url => {
    requests.push(String(url));
    return new Response(String(url) === sourceUrl ? html : '', {status:String(url) === sourceUrl ? 200 : 404});
  };
  try {
    return {profile:await fetchCareerFallback(expected), requests};
  } finally {
    globalThis.fetch=originalFetch;
  }
}

test('reviewed Duclos alias loads his full professional record and recent five', async () => {
  const {profile,requests}=await lookup({
    name:'Matthieu Duclos',dob:'Apr 04, 1995',height:'6\' 3"',weight:'185 lbs.'
  });
  assert.equal(requests[0],sourceUrl);
  assert.equal(profile.record,'11-3-0');
  assert.equal(profile.historyComplete,true);
  assert.equal(profile.history.length,14);
  assert.equal(profile.recent.length,5);
  assert.deepEqual(profile.recent.map(fight=>fight.result),['W','W','W','W','W']);
  assert.equal(profile.recent.at(-1).opponent,'Daichi Henry Mikami');
});

test('reviewed alias requires the expected and source birth dates and source name', async () => {
  for (const dob of ['', 'Apr 4, 1996']) {
    const {profile,requests}=await lookup({name:'Matthieu Duclos',dob});
    assert.equal(profile,null);
    assert.equal(requests.includes(sourceUrl),false);
  }
  for (const changes of [{dob:'Apr 4, 1996'},{name:'Another Duclos'}]) {
    const {profile}=await lookup({name:'Matthieu Duclos',dob:'Apr 4, 1995'},fixture(changes));
    assert.equal(profile,null);
  }
  const {profile,requests}=await lookup({name:'Matthew Duclos',dob:'Apr 4, 1995'});
  assert.equal(profile,null);
  assert.equal(requests.includes(sourceUrl),false);
});

test('Sherdog win rows retain the unspecified decision subtype', () => {
  const {career}=parseSherdogCareerProfile(fixture(),sourceUrl);
  assert.equal(career.winsByKnockout,9);
  assert.equal(career.winsBySubmission,0);
  assert.equal(career.decisionWins,2);
  assert.equal(career.unanimousDecisionWins,1);
  assert.equal(career.splitDecisionWins,0);
  assert.equal(career.otherDecisionWins,1);
  assert.equal(career.decisionBreakdownComplete,true);
});

test('an opponent named Win does not turn a decision loss into a win', () => {
  const html=fixture().replace(
    '<td>Wissame Akhmouch</td><td>Oct / 19 / 2019</td><td>Submission</td>',
    '<td>Win Htet</td><td>Oct / 19 / 2019</td><td>Decision (Split)</td>'
  );
  const {career}=parseSherdogCareerProfile(html,sourceUrl);
  assert.equal(career.unanimousDecisionWins,1);
  assert.equal(career.splitDecisionWins,0);
  assert.equal(career.otherDecisionWins,1);
  assert.equal(career.decisionBreakdownKnownWins,2);
});
