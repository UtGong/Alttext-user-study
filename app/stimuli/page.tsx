import Link from "next/link";
import { StimulusCatalogImage } from "@/components/StimulusCatalogImage";
import { CONDITION_LABELS, STUDY_CONDITIONS } from "@/lib/config";
import { stimuli } from "@/lib/stimuli";


const complexityLevels = ["low", "medium", "high", "unknown"] as const;

export default function StimulusCatalogPage() {
  const totals = Object.fromEntries(
    complexityLevels.map((level) => [level, stimuli.filter((stimulus) => stimulus.complexityLevel === level).length])
  );

  return (
    <main id="main-content" className="container catalog-page">
      <section className="panel">
        <p><Link href="/">Return to study</Link></p>
        <h1>Study Stimulus Catalog</h1>
        <p className="warning">Researcher reference. Do not share condition descriptions with participants.</p>
        <p>21 comprehension trials and 3 preference trials. Artwork 23 is held in reserve.</p>
        <p>Complexity is shown when the artwork and target items match the original scores.</p>
        <dl className="catalog-summary">
          {complexityLevels.map((level) => <div key={level}><dt>{level}</dt><dd>{totals[level]}</dd></div>)}
        </dl>
      </section>

      {stimuli.map((stimulus) => (
        <article className="panel catalog-stimulus" key={stimulus.uuid}>
          <h2>Artwork {stimulus.rowIndex}</h2>
          <p><strong>Stage:</strong> {stimulus.role} {stimulus.role === "comprehension" ? stimulus.imageSet : ""}</p>
          <p><strong>Complexity:</strong> {stimulus.complexityLevel}{stimulus.complexityScore !== undefined && ` (${stimulus.complexityScore.toFixed(4)})`}</p>
          <StimulusCatalogImage filename={stimulus.imageFilename} uuid={stimulus.uuid} />

          <h3>Item set</h3>
          <ol>{stimulus.targetElements.map((item) => <li key={item}>{item}</li>)}</ol>

          <h3>Descriptions</h3>
          <div className="catalog-descriptions">
            {STUDY_CONDITIONS.map((condition) => (
              <section className="question-card" key={condition}>
                <h4>{CONDITION_LABELS[condition]}</h4>
                <p className="help-text">
                  Spatial expressions: {stimulus.descriptionMetrics?.[condition]?.spatialExpressionCount ?? "Unavailable"};
                  {" "}Kendall&apos;s τ: {stimulus.descriptionMetrics?.[condition]?.kendallTau?.toFixed(3) ?? "Unavailable"}
                </p>
                <p>{stimulus.descriptions[condition]}</p>
              </section>
            ))}
          </div>
        </article>
      ))}

    </main>
  );
}
