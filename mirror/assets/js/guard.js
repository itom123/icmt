document.addEventListener('contextmenu', (e) => {
  if (e.pointerType === 'touch' && e.target.closest('input')) return;
  e.preventDefault();
});
