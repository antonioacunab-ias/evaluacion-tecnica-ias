<script setup lang="ts">
import { computed, ref, toRef } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';
import { ApiError } from '@/shared/http';
import { useAsesorasPage } from './useAsesoras';

const props = defineProps<{ zonaId: string }>();
const emit = defineEmits<{ sessionInvalid: [] }>();

const pagina = ref(1);
const query = useAsesorasPage(toRef(props, 'zonaId'), pagina);

const totalPages = computed(() => {
  const data = query.data.value;
  return data ? Math.max(1, Math.ceil(data.total / data.tamano)) : 1;
});
const forbidden = computed(() => {
  const error = query.error.value;
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
});
const ESTADO_LABEL = {
  activa: 'Activa',
  pendiente_cartera: 'Pendiente de cartera',
  retirada: 'Retirada',
};
</script>

<template>
  <section class="card" aria-labelledby="list-title">
    <h2 id="list-title">Asesoras activas y en pendiente de cartera</h2>

    <!-- Skeleton con la forma de la tabla: la carga se percibe más rápida y la página no "salta". -->
    <div v-if="query.isPending.value" role="status" aria-busy="true">
      <span class="sr-only">Cargando asesoras…</span>
      <div v-for="row in 6" :key="row" class="skeleton-row" aria-hidden="true">
        <Skeleton height="1.5rem" />
      </div>
    </div>

    <div v-else-if="forbidden">
      <Message severity="error" :closable="false">
        El usuario no corresponde a la zona {{ zonaId }}. Vuelve a ingresar con tus datos.
      </Message>
      <Button label="Volver a ingresar" class="mt" @click="emit('sessionInvalid')" />
    </div>

    <div v-else-if="query.isError.value">
      <Message severity="error" :closable="false"
        >No pudimos cargar las asesoras. Revisa la conexión.</Message
      >
      <Button label="Reintentar" class="mt" @click="query.refetch()" />
    </div>

    <p v-else-if="!query.data.value?.total">Todavía no hay asesoras activas en tu zona.</p>

    <template v-else>
      <table class="table" :aria-busy="query.isFetching.value">
        <caption class="sr-only">
          Asesoras de la zona
          {{
            zonaId
          }}, página
          {{
            pagina
          }}
          de
          {{
            totalPages
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Código</th>
            <th scope="col">Nombre</th>
            <th scope="col">Celular</th>
            <th scope="col">Estado</th>
            <th scope="col">Categoría</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="asesora in query.data.value.items" :key="asesora.codigo">
            <td>{{ asesora.codigo }}</td>
            <td>{{ asesora.nombreCompleto }}</td>
            <td>{{ asesora.celular }}</td>
            <td>{{ ESTADO_LABEL[asesora.estado] }}</td>
            <td>{{ asesora.categoria }}</td>
          </tr>
        </tbody>
      </table>

      <nav class="pager" aria-label="Paginación">
        <Button label="Anterior" severity="secondary" :disabled="pagina <= 1" @click="pagina--" />
        <!-- role="status": el lector de pantalla anuncia la página al cambiarla. -->
        <span role="status"
          >Página {{ pagina }} de {{ totalPages }} · {{ query.data.value.total }} asesoras</span
        >
        <Button
          label="Siguiente"
          severity="secondary"
          :disabled="pagina >= totalPages"
          @click="pagina++"
        />
      </nav>
    </template>
  </section>
</template>

<style scoped>
.card {
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  overflow-x: auto;
}
h2 {
  margin-top: 0;
  font-size: 1.1rem;
}
.table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  padding: var(--space-2);
  text-align: left;
  border-bottom: 1px solid var(--color-border);
}
.pager {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
  justify-content: space-between;
  margin-top: var(--space-4);
}
.skeleton-row {
  padding: var(--space-2) 0;
}
.mt {
  margin-top: var(--space-4);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
