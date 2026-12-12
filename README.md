# shared

Cod comun pentru aplicațiile Talantul în negot, publicat la `https://talantul-in-negot.github.io/shared/`.

## robotel.v1.js

Robotelul (asistentul) din colțul aplicațiilor. Fiecare aplicație îi dă propriile date:

```html
<script src="https://talantul-in-negot.github.io/shared/robotel.v1.js"></script>
<script>
  if (window.Robotel) Robotel.init({
    glosar:   [['termen', 'tab', 'text de căutat pe pagină', 'definiție']],
    faq:      [[/regex/, 'tab', 'răspuns']],
    sugestii: ['Întrebare sugerată'],
    deschide: tab => { /* cum schimbă aplicația fila */ },
    zona:     'main section.active',
  });
</script>
```

Opțiuni în plus: `titlu`, `subtitlu`, `placeholder`, `negasit`, `nota`, `treiD` (robot 3D, implicit `true`).

**Atenție:** o modificare aici se vede în toate aplicațiile care folosesc fișierul. Schimbările care nu sunt compatibile cu versiunea veche merg într-un fișier nou (`robotel.v2.js`).
