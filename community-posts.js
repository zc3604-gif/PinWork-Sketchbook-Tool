export function communityImageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

export async function loadCommunityStore() {
  const [{ auth, db }, firestore] = await Promise.all([
    import('./firebase.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'),
  ]);
  const posts = firestore.collection(db, 'communityPosts');
  const snapshotRef = post => firestore.doc(post, 'content', 'snapshot');

  return {
    async list() {
      const query = firestore.query(posts, firestore.orderBy('postedAt', 'desc'), firestore.limit(40));
      const result = await firestore.getDocs(query);
      return result.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    },
    async user() {
      await auth.authStateReady();
      return auth.currentUser;
    },
    async publish(book, coverSeed) {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw Error('Sign in to post a sketchbook.');
      const post = firestore.doc(posts);
      const batch = firestore.writeBatch(db);
      batch.set(post, {
        ownerId: user.uid,
        title: book.title,
        coverSeed: Number.isInteger(coverSeed) ? coverSeed : null,
        thumbnail: book.images.map(image => communityImageUrl(image.thumbnail)).find(Boolean) ?? '',
        postedAt: firestore.serverTimestamp(),
      });
      batch.set(snapshotRef(post), { book: JSON.parse(JSON.stringify(book)) });
      await batch.commit();
      return post.id;
    },
    async get(id) {
      const post = firestore.doc(posts, id);
      const [summary, snapshot] = await Promise.all([
        firestore.getDoc(post),
        firestore.getDoc(snapshotRef(post)),
      ]);
      return summary.exists() && snapshot.exists() ? { ...summary.data(), ...snapshot.data() } : null;
    },
    async remove(id) {
      const post = firestore.doc(posts, id);
      const batch = firestore.writeBatch(db);
      batch.delete(snapshotRef(post));
      batch.delete(post);
      await batch.commit();
    },
  };
}
