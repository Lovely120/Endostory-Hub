-- =============================================================================
-- Les six projets EndoStory. Aucune donnée inventée : avancement 0 %,
-- statut « À initialiser », chef de projet non attribué (aucun membre).
-- Les objectifs sont repris uniquement lorsqu'ils ont été fournis.
-- =============================================================================
insert into public.projects (name, slug, category, description, objectives, color) values
('EndoPulse', 'endopulse', 'Santé digitale',
 'Application numérique dédiée aux femmes atteintes d''endométriose.',
 'Développer des solutions digitales adaptées aux besoins des femmes concernées par l''endométriose.', '#56007D'),
('EndoCom', 'endocom', 'Communication et événementiel',
 'Projet responsable de la communication de l''incubateur EndoStory sur les réseaux sociaux et de l''organisation de ses événements.',
 'Développer la visibilité d''EndoStory et renforcer l''engagement de sa communauté.', '#B72AAC'),
('MédiaJeune', 'mediajeune', 'Média et impact social',
 'Média digital engagé donnant la parole à la jeunesse. À partir de témoignages et de réalités vécues, MédiaJeune produit des contenus permettant de comprendre les enjeux sociaux, éducatifs et citoyens et de faire émerger des pistes d''action.',
 '', '#FA93E0'),
('Certibloom', 'certibloom', 'Formation et certification IT',
 'Projet porté par des femmes visant à accompagner les élèves dans le passage de certifications informatiques.',
 'Favoriser l''accès aux certifications IT et le développement des compétences numériques.', '#7BE8FE'),
('EndoLeague', 'endoleague', 'Data Science et intelligence artificielle',
 'Projet permettant aux membres de participer à des compétitions de Data Science sur Kaggle.',
 'Développer les compétences techniques et favoriser l''apprentissage par la compétition.', '#8A1FA0'),
('INCA', 'inca', 'Automatisation et cybersécurité',
 'Plateforme collaborative de téléchargement et de gestion de scripts d''installation et de configuration automatisée. Projet entrepreneurial porté par une femme.',
 'Sécuriser les systèmes informatiques et accompagner la montée en compétences techniques.', '#D45FC4')
on conflict (slug) do nothing;
