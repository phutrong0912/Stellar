import { useState } from 'react';
import { TestCreditScore } from './TestCreditScore.js';
import { TestLoanQuote } from './TestLoanQuote.js';
import { WorkspaceCover } from './WorkspaceCover.js';

export function SampleTools() {
  const [tool, setTool] = useState<'quote' | 'score'>('quote');

  return (
    <div className="sample-tools">
      <div className="card">
        <WorkspaceCover id="sample-tools-title" title="Tình huống tính thử" image="calculator">
          Thử thay số tiền, kỳ hạn và dòng tiền để xem hạn mức và lịch trả thay đổi thế nào.
        </WorkspaceCover>
        <div className="tool-switch" role="group" aria-label="Công cụ tính thử">
          <button type="button" aria-pressed={tool === 'quote'} aria-controls="tool-quote" onClick={() => setTool('quote')}>
            Hạn mức và lịch trả
          </button>
          <button type="button" aria-pressed={tool === 'score'} aria-controls="tool-score" onClick={() => setTool('score')}>
            Điểm tín nhiệm mẫu
          </button>
        </div>
      </div>
      <div id="tool-quote" hidden={tool !== 'quote'}><TestLoanQuote /></div>
      <div id="tool-score" hidden={tool !== 'score'}><TestCreditScore /></div>
    </div>
  );
}
