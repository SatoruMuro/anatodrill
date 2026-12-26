import { useLanguage } from '../lib/language';
import { difficulties, type ChallengeLevel, type Difficulty } from '../lib/levels';
import './levels.css';

type Props =
  | { single: true; value: ChallengeLevel; onChange: (value: ChallengeLevel) => void }
  | { single?: false; value: Difficulty[]; onChange: (value: Difficulty[]) => void };

export function LevelPicker(props: Props) {
  const { levels, t } = useLanguage();
  function select(level: ChallengeLevel) {
    if (props.single) return props.onChange(level);
    if (level === 'all') return props.onChange([]);
    const next = difficulties.filter(d => props.value.includes(d) !== (level === d));
    props.onChange(next.length === difficulties.length ? [] : next);
  }
  return <div className="level-picker" role="group" aria-label={t('出題レベル', 'Difficulty')}>
    {!props.single && <div>{t('出題レベル', 'Difficulty')} <small>{t('複数選択可', 'Select one or more')}</small></div>}
    <div className="level-options">
      {([...difficulties, 'all'] as const).map(level => {
        const selected = props.single ? level === props.value :
          level === 'all' ? !props.value.length : props.value.includes(level);
        return <button type="button" key={level} aria-pressed={selected} onClick={() => select(level)}>
          {levels[level]}
        </button>;
      })}
    </div>
  </div>;
}
