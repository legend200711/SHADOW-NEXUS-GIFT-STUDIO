// Each view renders into its own root element so listeners die with the view.
export function viewRoot(el) {
  const root = document.createElement('div');
  el.appendChild(root);
  return root;
}
