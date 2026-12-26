import { useState } from 'react';

import { HOLD_COLORS } from '../data/holds';
import { gradeLabel, MAX_GRADE } from '../lib/logic';
import { Button } from './Button';
import { Card } from './Card';
import { Chip } from './Chip';

const GRADES = Array.from({ length: MAX_GRADE + 1 }, (_, i) => i);

export function ProblemPicker({ onAdd, onCancel }: { onAdd: (grade: number, color: string) => void; onCancel?: () => void }) {
  const [grade, setGrade] = useState(3);
  const [color, setColor] = useState('Yellow');
  return (
    <Card>
      <h2 className="text-[17px] font-bold">What are you trying?</h2>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {GRADES.map((g) => (
          <Chip key={g} label={gradeLabel(g)} selected={g === grade} onClick={() => setGrade(g)} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(HOLD_COLORS).map(([name, hex]) => (
          <Chip key={name} label={name} swatch={hex} selected={name === color} onClick={() => setColor(name)} />
        ))}
      </div>
      <div className="flex gap-2">
        <Button kind="primary" className="flex-1" onClick={() => onAdd(grade, color)}>
          Add problem
        </Button>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
      </div>
    </Card>
  );
}
