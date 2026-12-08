import { useState } from 'react';
import { DishResultFlow } from '../../../src/features/result/screens/DishResultFlow';
import { validScoredResult, type ResultInput, type ResultReadState } from '../../../src/features/result/services/resultPresentation';
import { dishResultFixture, scoredResultFixture, type ResultCase } from './dishResultFixtures';
import { ResultCasePicker } from './ResultCasePicker';

const photos = [require('../../../assets/brand/result/pho.png'), require('../../../assets/brand/result/rice.png'), require('../../../assets/brand/result/bun.png')];
export function DishResultPreview({ noConsensus = false, onHome, onNewSession, onOtherScreen }: { noConsensus?: boolean; onHome: () => void; onNewSession: () => void; onOtherScreen: () => void }) {
  const [fixture, setFixture] = useState<{ id: ResultCase; revision: number }>({ id: noConsensus ? 'empty-r1' : 'top3', revision: 0 });
  const [readOverride, setReadOverride] = useState<ResultReadState>();
  const [actionFails, setActionFails] = useState(false), [intro, setIntro] = useState(true);
  const [recoveredInput, setRecoveredInput] = useState<ResultInput>();
  const { input: fixtureInput, readState } = dishResultFixture(fixture.id), state = readOverride ?? readState;
  const input = recoveredInput ?? fixtureInput;
  const result = input.capability === 'scored-v4' ? input.result : undefined;
  const decided = !!result && validScoredResult(result) && result.status === 'DECIDED' && state === 'ready';
  const artworkSources = result && fixture.id !== 'missing' ? Object.fromEntries(result.topDishes.map((item, index) => [item.dish.dishId, photos[index]!])) : undefined;
  const changeCase = (id: ResultCase) => { setFixture(previous => ({ id, revision: previous.revision + 1 })); setReadOverride(undefined); setRecoveredInput(undefined); setIntro(false); };
  const receiveResult = () => {
    // Simulate a fresh valid response, never bypass validation of the malformed fixture.
    if (fixture.id === 'invalid' && fixtureInput.capability === 'scored-v4') {
      setRecoveredInput({ capability: 'scored-v4', result: { ...scoredResultFixture(), resultId: fixtureInput.result.resultId } });
    }
    setIntro(true);
    setReadOverride('ready');
  };
  const controls = __DEV__ ? <ResultCasePicker key={`${noConsensus ? 'no-consensus' : 'result'}-${fixture.id}-${fixture.revision}-${state}`} noConsensus={noConsensus} decided={decided} locked={false} onCase={changeCase} onOtherScreen={onOtherScreen} onCelebrate={decided ? () => { setIntro(true); setFixture(previous => ({ ...previous, revision: previous.revision + 1 })); } : undefined} onReadReady={state !== 'ready' ? receiveResult : undefined} onActionFailure={() => setActionFails(value => !value)} /> : null;
  // Case pickers sit beside the screen: the product result frame has no test-tools slot.
  return <><DishResultFlow key={`${fixture.id}-${fixture.revision}`} input={input} readState={state} artworkSources={artworkSources} celebrate={intro} members={[{ id: 'ui-own', label: 'Bạn' }, { id: 'ui-linh', label: 'Linh' }, { id: 'ui-nam', label: 'Nam' }]}
    onHome={onHome} onNewSession={onNewSession} onRetryResult={receiveResult}
    onExternalAction={() => ({ ok: !actionFails })} />{controls}</>;
}
