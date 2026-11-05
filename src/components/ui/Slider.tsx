import styles from './Slider.module.css';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
  showLabels?: boolean;
  labels?: string[];
  marks?: number[];
  ariaLabel?: string;
  valueText?: string;
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  showLabels = false,
  labels,
  marks = [],
  ariaLabel,
  valueText
}: SliderProps) {
  const percentage = ((value - min) / (max - min)) * 100;

  const getMarkPercentage = (mark: number) => ((mark - min) / (max - min)) * 100;

  return (
    <div class={styles.container}>
      {label && <label class={styles.label}>{label}</label>}
      <div class={styles.sliderWrapper}>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseInt((e.target as HTMLInputElement).value, 10))}
          class={styles.input}
          style={{ '--progress': `${percentage}%` } as any}
          aria-label={ariaLabel || label}
          aria-valuetext={valueText}
        />
        {marks.length > 0 && (
          <div class={styles.marks} aria-hidden="true">
            {marks.map(mark => (
              <span
                key={mark}
                class={styles.mark}
                style={{ left: `${getMarkPercentage(mark)}%` }}
              />
            ))}
          </div>
        )}
      </div>
      {showLabels && labels && (
        <div class={styles.labels}>
          {labels.map((l, i) => (
            <span key={i} class={styles.tickLabel}>{l}</span>
          ))}
        </div>
      )}
    </div>
  );
}
