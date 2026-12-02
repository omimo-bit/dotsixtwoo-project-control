(() => {
  'use strict';

  const view = $('#mainView');
  const dialog = $('#profilePhotoDialog');
  const input = $('#profilePhotoInput');
  const status = $('#profilePhotoStatus');
  const remove = $('#removeProfilePhoto');
  const images = [$('#cardProfilePhoto'), $('#headerProfilePhoto')];
  const initials = [$('#cardProfileInitials'), $('#headerProfileInitials')];
  const week = $('#overviewWeek');
  const dayName = new Intl.DateTimeFormat('id-ID', {weekday: 'short', timeZone: 'UTC'});
  const fullDay = new Intl.DateTimeFormat('id-ID', {dateStyle: 'full', timeZone: 'UTC'});
  const counts = $('#overviewPriorityStats');
  let shownAccount = '';
  let photoUrl = '';
  let renderedWeek = '';
  let storing = false;

  function accountKey() {
    return view.classList.contains('hidden') ? '' : String(state.user?.userId || '');
  }

  async function photoFor(account, write) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('dotsixtwoo-profile-photos', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('photos');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction('photos', write === undefined ? 'readonly' : 'readwrite');
        const photos = transaction.objectStore('photos');
        const request = write === undefined ? photos.get(account) : write === null ? photos.delete(account) : photos.put(write, account);
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }

  function displayPhoto(blob) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = blob ? URL.createObjectURL(blob) : '';
    images.forEach(image => {
      image.classList.toggle('hidden', !blob);
      if (blob) image.src = photoUrl;
      else image.removeAttribute('src');
    });
    initials.forEach(label => label.classList.toggle('hidden', Boolean(blob)));
    remove.classList.toggle('hidden', !blob);
    if (!storing) remove.disabled = false;
  }

  async function renderAccount() {
    const account = accountKey();
    if (account === shownAccount) return;
    shownAccount = account;
    displayPhoto(null);
    if (!account) {
      if (dialog.open) dialog.close();
      return;
    }

    const {name, role} = state.user;
    $('#overviewProfileName').textContent = name || 'Akun saya';
    $('#overviewProfileRole').textContent = role || '';
    const letters = String(name || '').trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    initials.forEach(label => { label.textContent = letters || 'D2'; });
    try {
      const photo = await photoFor(account);
      if (account === accountKey() && !storing) displayPhoto(photo);
    } catch {
      // Browser storage can be disabled. The account still has an initials view.
    }
  }

  function openPhotoDialog() {
    if (!accountKey()) return;
    input.value = '';
    status.textContent = '';
    dialog.showModal();
  }

  async function resizePhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      throw new Error('Pilih JPG, PNG, atau WebP dengan ukuran maksimal 10 MB.');
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        throw new Error('File foto tidak dapat dibaca.');
      }
      const scale = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', {alpha: false});
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('Foto gagal diproses.')),
        'image/jpeg', .86
      ));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function setPhoto(file) {
    const account = accountKey();
    if (storing || !account) return;
    storing = true;
    input.disabled = remove.disabled = true;
    status.textContent = '';
    try {
      const blob = file ? await resizePhoto(file) : null;
      if (account !== accountKey()) return;
      await photoFor(account, blob);
      if (account !== accountKey()) return;
      displayPhoto(blob);
      if (dialog.open) dialog.close();
      toast(blob ? 'Foto profil disimpan di browser ini.' : 'Foto profil dihapus.');
    } catch (error) {
      if (account === accountKey() && dialog.open) {
        status.textContent = error instanceof DOMException ? 'Browser gagal menyimpan perubahan foto.' : error.message;
      }
    } finally {
      storing = false;
      input.disabled = remove.disabled = false;
      input.value = '';
    }
  }

  function renderWeek() {
    const date = todayKey();
    if (renderedWeek === date) return;
    const monday = new Date(date + 'T12:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const cells = Array.from({length: 7}, (_, index) => {
      const day = new Date(monday);
      day.setUTCDate(day.getUTCDate() + index);
      const cell = document.createElement('span');
      const dayNumber = document.createElement('strong');
      cell.setAttribute('aria-label', fullDay.format(day));
      if (day.toISOString().slice(0, 10) === date) cell.setAttribute('aria-current', 'date');
      dayNumber.textContent = day.getUTCDate();
      cell.append(dayName.format(day), dayNumber);
      return cell;
    });
    week.replaceChildren(...cells);
    renderedWeek = date;
  }

  function renderOverview() {
    if (!accountKey()) return;
    renderWeek();

    $$('#homeProjects .project-summary-row').forEach(row => {
      row.style.setProperty('--pulse', row.querySelector('.progress > span').style.width);
      const projectLink = row.querySelector('button');
      const details = row.querySelector('.item-meta').textContent;
      projectLink.title = [projectLink.textContent, details].filter(Boolean).join(' — ');
    });

    const tasks = state.tasks.filter(task => !task.archivedAt);
    const done = tasks.filter(task => task.status === 'Completed').length;
    const percent = tasks.length ? Math.round(done * 100 / tasks.length) : 0;
    $('#overviewTaskPercent').textContent = tasks.length ? percent + '%' : '—';
    $('#overviewTaskRing').style.setProperty('--task-percent', percent + '%');
    $('#overviewTaskRatio').textContent = tasks.length ? done + ' dari ' + tasks.length + ' task saya' : 'Belum ada task saya';

    const d = state.dashboard;
    const stats = [['Overdue', d?.overdueTasks], ['Blocked', d?.blockedTasks], ['MOM Pending', d?.momPending]];
    counts.replaceChildren(...stats.map(([label, value]) => {
      const segment = document.createElement('div');
      const number = document.createElement('strong');
      number.textContent = d ? (Number(value) || 0) : '—';
      segment.append(number, label);
      return segment;
    }));
  }

  $('#profileAvatar').addEventListener('click', openPhotoDialog);
  $('#editProfilePhoto').addEventListener('click', openPhotoDialog);
  input.addEventListener('change', () => {
    if (input.files[0]) setPhoto(input.files[0]);
  });
  remove.addEventListener('click', () => setPhoto(null));

  const modules = $('.nav-modules');
  document.addEventListener('click', event => {
    if (modules.open && (!modules.contains(event.target) || event.target.closest('button[data-go]'))) modules.open = false;
  });
  modules.addEventListener('keydown', event => {
    if (event.key === 'Escape' && modules.open) {
      modules.open = false;
      modules.querySelector('summary').focus();
    }
  });

  new MutationObserver(() => {
    renderAccount();
    renderOverview();
  }).observe(view, {attributes: true, attributeFilter: ['class']});
  const dataObserver = new MutationObserver(renderOverview);
  ['#metrics', '#homeProjects'].forEach(selector => dataObserver.observe($(selector), {childList: true}));
  renderAccount();
  renderOverview();
})();
