import { difficulties, levelNames, type ChallengeLevel, type Difficulty } from '../lib/levels';
import './levels.css';

type Props =
  | { single: true; value: ChallengeLevel; onChange: (value: ChallengeLevel) => void }
  | { single?: false; value: Difficulty[]; onChange: (value: Difficulty[]) => void };

export function LevelPicker(props: Props) {
  function select(level: ChallengeLevel) {
    if (props.single) return props.onChange(level);
    if (level === 'all') return props.onChange([]);
    const next = difficulties.filter(d => props.value.includes(d) !== (level === d));
    props.onChange(next.length === difficulties.length ? [] : next);
  }
  return <div className="level-picker" role="group" aria-label="出題レベル">
    {!props.single && <div>出題レベル <small>複数選択可</small></div>}
    <div className="level-options">
      {([...difficulties, 'all'] as const).map(level => {
        const selected = props.single ? level === props.value :
          level === 'all' ? !props.value.length : props.value.includes(level);
        return <button type="button" key={level} aria-pressed={selected} onClick={() => select(level)}>
          {levelNames[level]}
        </button>;
      })}
    </div>
  </div>;
}
