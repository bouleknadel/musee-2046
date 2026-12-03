# Catalogue autres langages (C#, Python, Java, SQL)

Les mêmes familles de gaspillage existent partout : copier au lieu de construire, tout charger au lieu de lire au fil
de l'eau, répéter une requête au lieu de la grouper. Identifiants `CS-xx`, `PY-xx`, `JAVA-xx`, `SQL-xx`.
Le scan automatique vise le JavaScript : pour ces langages, la détection se fait à la relecture (étape c).

---

## C#

### CS-01 — Concaténation de `string` dans une boucle (→ `StringBuilder`)
- Ressource : CPU, mémoire
- Pourquoi ça consomme : `string` est immuable ; `s += x` recopie tout le texte à chaque tour : O(n²) en temps et des milliers d'objets pour le ramasse-miettes.
- Comment le détecter : `+=` sur une variable `string` dans `for`/`foreach`/`while`.
- Avant :
  ```csharp
  string csv = "";
  foreach (var l in lignes) csv += l.Nom + ";" + l.Annee + "\n";
  ```
- Après :
  ```csharp
  var sb = new StringBuilder(lignes.Count * 32);
  foreach (var l in lignes) sb.Append(l.Nom).Append(';').Append(l.Annee).Append('\n');
  string csv = sb.ToString();   // ou string.Join("\n", lignes.Select(...))
  ```
- Gain typique : ×10 à ×1000 selon la taille (10 000 lignes : secondes → millisecondes).

### CS-02 — Requête LINQ réévaluée plusieurs fois
- Ressource : CPU, E/S (si la source est une base)
- Pourquoi ça consomme : un `IEnumerable` LINQ est paresseux ; chaque `Count()`, `Any()` ou `foreach` le réexécute entièrement.
- Comment le détecter : même variable LINQ utilisée plusieurs fois ; `.Count()` puis `foreach` ; LINQ dans une boucle.
- Avant :
  ```csharp
  var actifs = users.Where(u => u.Actif);
  if (actifs.Count() > 0) foreach (var u in actifs) Envoyer(u);
  ```
- Après :
  ```csharp
  var actifs = users.Where(u => u.Actif).ToList();   // évalué une fois
  if (actifs.Count > 0) foreach (var u in actifs) Envoyer(u);
  ```
- Gain typique : une évaluation au lieu de deux (ou n).

### CS-03 — Requêtes N+1 avec Entity Framework
- Ressource : réseau, E/S base de données
- Pourquoi ça consomme : une requête pour la liste, puis une requête par élément pour charger sa relation (chargement paresseux).
- Comment le détecter : accès à une propriété de navigation (`commande.Client.Nom`) dans une boucle sur un résultat EF ; journal SQL avec n requêtes identiques.
- Avant :
  ```csharp
  foreach (var c in db.Commandes.ToList()) Console.WriteLine(c.Client.Nom);   // 1 + n requêtes
  ```
- Après :
  ```csharp
  foreach (var c in db.Commandes.Include(c => c.Client).AsNoTracking().ToList()) Console.WriteLine(c.Client.Nom);   // 1 requête
  // ou projection : db.Commandes.Select(c => new { c.Id, c.Client.Nom })
  ```
- Gain typique : n+1 allers-retours → 1.

## Python

### PY-01 — Concaténation de chaînes dans une boucle (→ `''.join`)
- Ressource : CPU, mémoire
- Pourquoi ça consomme : `str` est immuable ; `+=` peut recopier toute la chaîne (CPython l'optimise parfois, mais pas de façon garantie).
- Comment le détecter : `s += ...` dans un `for`/`while`.
- Avant :
  ```python
  sortie = ""
  for ligne in lignes:
      sortie += ligne.strip() + "\n"
  ```
- Après :
  ```python
  sortie = "\n".join(ligne.strip() for ligne in lignes)
  ```
- Gain typique : linéaire au lieu de quadratique sur de gros volumes.

### PY-02 — Lecture complète d'un gros fichier
- Ressource : mémoire, E/S
- Pourquoi ça consomme : `read()` ou `readlines()` charge tout le fichier en mémoire avant de commencer.
- Comment le détecter : `.read()`, `.readlines()`, `json.load` sur des fichiers volumineux ; `pandas.read_csv` sans `chunksize`.
- Avant :
  ```python
  for ligne in open("journal.log").readlines():
      traiter(ligne)
  ```
- Après :
  ```python
  with open("journal.log", encoding="utf-8") as f:
      for ligne in f:          # lecture ligne par ligne, mémoire constante
          traiter(ligne)
  ```
- Gain typique : mémoire = une ligne au lieu du fichier entier (Go → Ko).

### PY-03 — Liste construite entièrement alors qu'un générateur suffit
- Ressource : mémoire
- Pourquoi ça consomme : une liste en compréhension matérialise tous les éléments, même si on n'en parcourt qu'une partie ou qu'on les agrège.
- Comment le détecter : `sum([...])`, `any([...])`, `max([...])`, liste intermédiaire parcourue une seule fois.
- Avant :
  ```python
  total = sum([len(l) for l in open("gros.txt")])
  ```
- Après :
  ```python
  total = sum(len(l) for l in open("gros.txt"))   # générateur : aucun stockage intermédiaire
  ```
- Gain typique : mémoire O(1) au lieu de O(n) ; `any()` s'arrête au premier vrai.

## Java

### JAVA-01 — `String` concaténée dans une boucle (→ `StringBuilder`)
- Ressource : CPU, mémoire
- Pourquoi ça consomme : comme en C#, `String` est immuable ; dans une boucle, le compilateur ne peut pas réutiliser le tampon.
- Comment le détecter : `s += ...` ou `s = s + ...` dans `for`/`while`.
- Avant :
  ```java
  String json = "[";
  for (Invention i : inventions) json += "\"" + i.nom() + "\",";
  ```
- Après :
  ```java
  StringBuilder sb = new StringBuilder("[");
  for (Invention i : inventions) sb.append('"').append(i.nom()).append("\",");
  String json = sb.toString();   // ou String.join / Collectors.joining
  ```
- Gain typique : identique à CS-01.

## SQL

### SQL-01 — `SELECT *`
- Ressource : E/S disque, réseau, mémoire
- Pourquoi ça consomme : lit et transfère toutes les colonnes (y compris textes longs, blobs) alors qu'on en affiche deux ; empêche les index « couvrants ».
- Comment le détecter : `SELECT *` dans le code applicatif.
- Avant :
  ```sql
  SELECT * FROM inventions WHERE salle = 'energie';
  ```
- Après :
  ```sql
  SELECT id, nom, annee FROM inventions WHERE salle = 'energie';
  ```
- Gain typique : proportionnel à la largeur des colonnes évitées (souvent −50 à −90 % d'octets).

### SQL-02 — Requêtes N+1
- Ressource : réseau, E/S base
- Pourquoi ça consomme : une requête par ligne d'un premier résultat au lieu d'une jointure.
- Comment le détecter : requête SQL exécutée dans une boucle sur les résultats d'une autre.
- Avant :
  ```sql
  -- pour chaque salle (5 requêtes) :
  SELECT * FROM inventions WHERE salle = ?;
  ```
- Après :
  ```sql
  SELECT s.id, s.nom, i.id, i.nom FROM salles s JOIN inventions i ON i.salle = s.id;
  ```
- Gain typique : n+1 allers-retours → 1.

### SQL-03 — Index manquant sur une colonne filtrée ou jointe
- Ressource : E/S disque, CPU base
- Pourquoi ça consomme : sans index, la base lit toute la table (« full scan ») à chaque requête.
- Comment le détecter : `EXPLAIN` montre `Seq Scan` / `ALL` sur une grande table ; colonnes de `WHERE`, `JOIN`, `ORDER BY` sans index.
- Avant :
  ```sql
  SELECT id, nom FROM inventions WHERE salle = 'energie';   -- Seq Scan sur 1 000 000 lignes
  ```
- Après :
  ```sql
  CREATE INDEX idx_inventions_salle ON inventions (salle);  -- Index Scan
  ```
- Gain typique : de O(n) à O(log n) par requête ; à vérifier avec `EXPLAIN ANALYZE` (un index coûte un peu à l'écriture).
