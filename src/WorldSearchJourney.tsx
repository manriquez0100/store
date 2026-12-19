import './deepSearch.css';

const places = [
  ['Ciudad de México', 'Ciudad de México', 'México'],
  ['Madrid', 'Comunidad de Madrid', 'España'],
  ['Buenos Aires', 'Ciudad Autónoma', 'Argentina'],
  ['Nueva York', 'Estado de Nueva York', 'Estados Unidos'],
  ['A Coruña', 'Galicia', 'España'],
];

/** Visual accompaniment to an active search. The places are illustrative, not source telemetry. */
export function WorldSearchJourney() {
  return <div className="deep-world-journey" aria-hidden="true">
    <div className="deep-world-mark"><svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="19" /><ellipse cx="24" cy="24" rx="9" ry="19" /><path d="M5 24h38M9 13h30M9 35h30" /></svg><span /></div>
    <div className="deep-journey-content"><span className="deep-journey-caption">Un recorrido visual por el mundo de los libros</span>
      <div className="deep-places-window"><div className="deep-places-reel">{[...places, places[0]].map(([city, region, country], index) => <div className="deep-place" key={`${city}-${index}`}><strong>{city}</strong><span>{region} <i>·</i> {country}</span></div>)}</div></div>
    </div>
    <span className="deep-journey-dots"><i /><i /><i /></span>
  </div>;
}
