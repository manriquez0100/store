export function OurStory() {
  return (
    <section
      className="our-story"
      id="nuestra-historia"
      aria-labelledby="story-title"
      data-reveal
    >
      <div className="story-copy">
        <p className="eyebrow">Nuestra historia · Desde 2021</p>
        <h2 id="story-title">¿Quiénes somos?</h2>

        <p>
          Somos una librería independiente de León, Guanajuato. Los Libros de la
          Buena Memoria nació en 2021, durante la pandemia, para ayudar a las
          personas a encontrar esos libros que llevaban años buscando.
        </p>

        <p>
          Algunos estaban descatalogados. Otros ya no aparecían en las librerías
          de siempre. Aprendimos a rastrear ejemplares en librerías de México y
          de otros países.
        </p>

        <p className="story-purpose">
          Así nació nuestra especialidad:{" "}
          <strong>
            buscar el libro que no has encontrado y, si lo conseguimos, llevarlo
            hasta tu casa.
          </strong>
        </p>

        <p>
          Nuestro nombre viene de <cite>«Los libros de la buena memoria»</cite>,
          una canción de Luis Alberto Spinetta que inspiró este proyecto.
        </p>

        <p>
          También queremos que comprar en línea sea sencillo. Si prefieres pagar
          sin tarjeta, puedes hacerlo por adelantado en OXXO o por transferencia
          bancaria. No necesitas ingresar los datos de tu tarjeta en nuestra
          página.
        </p>
      </div>

      <figure className="founder">
        <img
          src="/images/fundador.webp"
          alt="Juan José Manrique Santos, fundador de Los Libros de la Buena Memoria"
          width={720}
          height={720}
          loading="lazy"
          decoding="async"
        />
        <figcaption>
          <h3>Juan José Manrique Santos</h3>
          <p className="founder-role">Fundador y desarrollador</p>
          <p>
            Ingeniero en Sistemas Computacionales, maestro en Ciencias de la
            Computación y científico de datos.
          </p>
          <p>
            Detrás de esta librería también hay tecnología: desarrollo esta
            plataforma para facilitar la búsqueda de esos libros que no has
            encontrado y acercarlos a quienes llevan tiempo esperándolos.
          </p>
        </figcaption>
      </figure>
    </section>
  );
}