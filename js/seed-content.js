import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
} from './firebase.js';
import {
  CONTENT_SECTION_IDS,
  cloneContentDefaults,
} from './content-defaults.js';

export async function seedContentCollection({ overwrite = false } = {}) {
  const user = auth.currentUser;
  if (!user?.uid) {
    throw new Error('Faça login com sua conta Google administrativa antes de executar a inicialização.');
  }

  const defaults = cloneContentDefaults();
  const created = [];
  const skipped = [];

  for (const sectionId of CONTENT_SECTION_IDS) {
    const path = `content/${sectionId}`;
    const ref = doc(db, 'content', sectionId);

    let exists = false;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (exists && !overwrite) {
      skipped.push(sectionId);
      continue;
    }

    const payload = {
      ...defaults[sectionId],
      section: sectionId,
      atualizadoEm: serverTimestamp(),
      atualizadoPor: user.uid,
    };

    try {
      await setDoc(ref, payload);
      created.push(sectionId);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return { created, skipped };
}

window.HiKalebSeed = {
  run: seedContentCollection,
};
