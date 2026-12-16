<template>
  <header class="header">
    <h1>Asesoras de mi zona</h1>
  </header>
  <main class="main">
    <p>Aurora Catálogo</p>
  </main>
</template>

<style scoped>
.header {
  padding: var(--space-4) var(--space-6);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
h1 {
  margin: 0;
  font-size: 1.25rem;
}
/* Mobile-first: una columna; en pantallas anchas, el ancho se limita para legibilidad. */
.main {
  display: grid;
  gap: var(--space-6);
  max-width: 60rem;
  margin-inline: auto;
  padding: var(--space-6) var(--space-4);
}
</style>
