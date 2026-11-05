import { Slider } from '../ui/Slider';
import {
  DEFAULT_FONT_SIZE_INDEX,
  FONT_SIZE_SLIDER_LABELS,
  MAX_FONT_SIZE_INDEX,
  getContentFontSize,
  getFontSizePercent
} from '../../data/fontSizes';
import styles from './FontSizePicker.module.css';

interface FontSizePickerProps {
  value: number;
  onChange: (value: number) => void;
}

export function FontSizePicker({ value, onChange }: FontSizePickerProps) {
  const previewSize = getContentFontSize(value);
  const percent = getFontSizePercent(value);

  return (
    <div class={styles.container}>
      <Slider
        value={value}
        min={0}
        max={MAX_FONT_SIZE_INDEX}
        step={1}
        onChange={onChange}
        showLabels
        labels={FONT_SIZE_SLIDER_LABELS}
        marks={[DEFAULT_FONT_SIZE_INDEX]}
        ariaLabel="Tamaño de letra"
        valueText={`${previewSize} píxeles, ${percent}% del tamaño predeterminado`}
      />

      <div class={styles.preview} style={{ fontSize: `${previewSize}px` }} aria-hidden="true">
        Escogido fui de Dios
      </div>

      <div class={styles.meta}>
        <span>{previewSize} px · {percent}%</span>
        {value !== DEFAULT_FONT_SIZE_INDEX && (
          <button
            type="button"
            class={styles.resetBtn}
            onClick={() => onChange(DEFAULT_FONT_SIZE_INDEX)}
          >
            Predeterminado
          </button>
        )}
      </div>
    </div>
  );
}
