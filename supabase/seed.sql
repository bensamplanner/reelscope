-- ============================================================================
-- REELSCOPE — Taxonomy Seed Data (Genres & Analysis Categories Only)
-- Contains NO fabricated movies, reviews, ratings, or fake statistics.
-- ============================================================================

INSERT INTO public.categories (name, slug, type, description, sort_order)
VALUES
  -- Editorial Analysis Disciplines
  ('Movie Reviews', 'movie-reviews', 'article_category', 'Critical evaluations of cinema craft, tone, and storytelling.', 1),
  ('Character Analysis', 'character-analysis', 'article_category', 'Psychological studies of character motivation, arcs, and subtext.', 2),
  ('Plot Explanations', 'plot-explanations', 'article_category', 'Clear structural breakdowns of complex or nonlinear narratives.', 3),
  ('Ending Explained', 'ending-explained', 'article_category', 'Close readings of final scenes, twists, and ambiguous conclusions.', 4),
  ('Hidden Details & Symbolism', 'hidden-details-symbolism', 'article_category', 'Visual motifs, foreshadowing, and thematic layering inside the frame.', 5),
  ('Storytelling & Filmmaking', 'storytelling-filmmaking', 'article_category', 'Directing, cinematography, editing rhythm, and sound design craft.', 6),

  -- Standard Cinema & Television Genres
  ('Drama', 'genre-drama', 'genre', NULL, 10),
  ('Thriller', 'genre-thriller', 'genre', NULL, 11),
  ('Crime', 'genre-crime', 'genre', NULL, 12),
  ('Science Fiction', 'genre-science-fiction', 'genre', NULL, 13),
  ('Mystery', 'genre-mystery', 'genre', NULL, 14),
  ('Action', 'genre-action', 'genre', NULL, 15),
  ('Comedy', 'genre-comedy', 'genre', NULL, 16),
  ('Horror', 'genre-horror', 'genre', NULL, 17),
  ('Documentary', 'genre-documentary', 'genre', NULL, 18),
  ('Biography', 'genre-biography', 'genre', NULL, 19),
  ('Romance', 'genre-romance', 'genre', NULL, 20),
  ('Historical', 'genre-historical', 'genre', NULL, 21),
  ('Animation', 'genre-animation', 'genre', NULL, 22),
  ('Adventure', 'genre-adventure', 'genre', NULL, 23),
  ('Fantasy', 'genre-fantasy', 'genre', NULL, 24)
ON CONFLICT (slug) DO NOTHING;
