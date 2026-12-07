function renderFamilyTree(family, person) {
  const node = (label, name, className = "") => `
    <div class="tree-node ${className}">
      <span class="role-lbl">${label.replace(/^Grand/, "Grand<wbr>")}</span>
      <strong>${name}</strong>
    </div>`;
  const partner = '<span class="tree-partner-line" aria-hidden="true"></span>';
  const elderLabel = person === "groom" ? family.elderBroLbl : family.elderSisLbl;
  const elderName = person === "groom" ? family.elderBro : family.elderSis;
  const role = person === "groom" ? family.groomRoleLbl : family.brideRoleLbl;
  return `
    <div class="tree-diagram">
      <div class="tree-grandparents">
        <div class="tree-pair">
          ${node(family.paternalGFLbl, family.paternalGF)}
          ${partner}
          ${node(family.paternalGMLbl, family.paternalGM)}
        </div>
        <div class="tree-pair">
          ${node(family.maternalGFLbl, family.maternalGF)}
          ${partner}
          ${node(family.maternalGMLbl, family.maternalGM)}
        </div>
      </div>
      <div class="tree-parents">
        ${node(family.fatherLbl, family.father, "is-parent")}
        ${partner}
        ${node(family.motherLbl, family.mother, "is-parent")}
      </div>
      <div class="tree-children">
        ${node(elderLabel, elderName)}
        ${node(role, family.fullName, "is-star")}
        ${node(family.youngerBroLbl, family.youngerBro)}
      </div>
    </div>
    <div class="family-addr-pill">${family.address}</div>`;
}
