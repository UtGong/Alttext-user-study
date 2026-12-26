"use client";

import { LikertScale } from "@/components/LikertScale";
import { QuestionAudioButton } from "@/components/QuestionAudioButton";

export type FeedbackMode = "researcher-led" | "self-guided";

type RatingItem = {
  name: string;
  question: string;
  value: number | null;
  onChange: (score: number) => void;
};

type FeedbackRatingGroupProps = {
  title: string;
  items: RatingItem[];
  labels: string[];
  mode: FeedbackMode;
  required: boolean;
  audioSpeed: number;
  voiceURI: string;
};

export function FeedbackRatingGroup({ title, items, labels, mode, required, audioSpeed, voiceURI }: FeedbackRatingGroupProps) {
  const scaleText = `${title} response scale: ${labels.map((label, index) => `${index + 1}, ${label}`).join(". ")}.`;
  return (
    <div className="feedback-rating-group">
      <div className="feedback-group-heading">
        <h4>{title}</h4>
        <QuestionAudioButton text={scaleText} label={`Read ${title.toLowerCase()} scale`} speed={audioSpeed} voiceURI={voiceURI} />
      </div>
      {mode === "researcher-led" ? (
        <div className="feedback-table-scroll">
          <table className="feedback-table">
            <caption className="sr-only">{title} ratings</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                {labels.map((label, index) => (
                  <th key={index} scope="col"><span className="feedback-score">{index + 1}</span><span>{label}</span></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={item.name}>
                  <th scope="row">{item.question}</th>
                  {labels.map((label, index) => {
                    const score = index + 1;
                    return (
                      <td key={score}>
                        <label className="feedback-cell-choice">
                          <input
                            type="radio"
                            name={item.name}
                            value={score}
                            checked={item.value === score}
                            onChange={() => item.onChange(score)}
                            required={required}
                            aria-label={`${item.question} ${score}: ${label}`}
                          />
                          <span className="sr-only">{score}: {label}</span>
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="feedback-scale-summary">{labels.map((label, index) => `${index + 1}: ${label}`).join(" · ")}</p>
          {items.map(item => (
            <LikertScale key={item.name} legend={item.question} name={item.name} value={item.value} onChange={item.onChange} required={required} labels={labels} audioSpeed={audioSpeed} voiceURI={voiceURI} />
          ))}
        </>
      )}
    </div>
  );
}
