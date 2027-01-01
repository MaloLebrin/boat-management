/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  eventStream: typeof routes['event_stream']
  subscribe: typeof routes['subscribe']
  unsubscribe: typeof routes['unsubscribe']
  health: {
    show: typeof routes['health.show']
  }
  dashboard: typeof routes['dashboard'] & {
    layout: {
      update: typeof routes['dashboard.layout.update']
      destroy: typeof routes['dashboard.layout.destroy']
    }
  }
  designSystem: typeof routes['design_system']
  sitemap: typeof routes['sitemap']
  boats: {
    index: typeof routes['boats.index']
    create: typeof routes['boats.create']
    store: typeof routes['boats.store']
    show: typeof routes['boats.show']
    navigation: typeof routes['boats.navigation']
    maintenanceLog: {
      download: typeof routes['boats.maintenanceLog.download']
    }
    export: {
      maintenance: typeof routes['boats.export.maintenance']
      maintenanceTasks: typeof routes['boats.export.maintenanceTasks']
      fuelLogs: typeof routes['boats.export.fuelLogs']
      navigationLogs: typeof routes['boats.export.navigationLogs']
      budget: typeof routes['boats.export.budget']
    }
    budget: typeof routes['boats.budget'] & {
      entries: {
        store: typeof routes['boats.budget.entries.store']
        update: typeof routes['boats.budget.entries.update']
        destroy: typeof routes['boats.budget.entries.destroy']
      }
    }
    portStays: {
      store: typeof routes['boats.portStays.store']
      update: typeof routes['boats.portStays.update']
      destroy: typeof routes['boats.portStays.destroy']
    }
    edit: typeof routes['boats.edit']
    update: typeof routes['boats.update']
    destroy: typeof routes['boats.destroy']
    restore: typeof routes['boats.restore']
    forceDestroy: typeof routes['boats.forceDestroy']
    status: {
      update: typeof routes['boats.status.update']
    }
    pricing: {
      update: typeof routes['boats.pricing.update']
    }
    owners: {
      store: typeof routes['boats.owners.store']
      destroy: typeof routes['boats.owners.destroy']
    }
    engines: {
      show: typeof routes['boats.engines.show']
      photos: {
        store: typeof routes['boats.engines.photos.store']
        destroy: typeof routes['boats.engines.photos.destroy']
      }
      parts: {
        show: typeof routes['boats.engines.parts.show']
        photos: {
          store: typeof routes['boats.engines.parts.photos.store']
          destroy: typeof routes['boats.engines.parts.photos.destroy']
        }
      }
    }
    batteries: {
      store: typeof routes['boats.batteries.store']
      update: typeof routes['boats.batteries.update']
      instrumentKey: typeof routes['boats.batteries.instrumentKey']
      destroy: typeof routes['boats.batteries.destroy']
    }
    tanks: {
      store: typeof routes['boats.tanks.store']
      update: typeof routes['boats.tanks.update']
      instrumentKey: typeof routes['boats.tanks.instrumentKey']
      destroy: typeof routes['boats.tanks.destroy']
    }
    instrumentMapping: {
      apply: typeof routes['boats.instrumentMapping.apply']
    }
    sails: {
      show: typeof routes['boats.sails.show']
      photos: {
        store: typeof routes['boats.sails.photos.store']
        destroy: typeof routes['boats.sails.photos.destroy']
      }
    }
    rig: {
      show: typeof routes['boats.rig.show']
      photos: {
        store: typeof routes['boats.rig.photos.store']
        destroy: typeof routes['boats.rig.photos.destroy']
      }
    }
    maintenanceTasks: {
      store: typeof routes['boats.maintenanceTasks.store']
      update: typeof routes['boats.maintenanceTasks.update']
      done: typeof routes['boats.maintenanceTasks.done']
      destroy: typeof routes['boats.maintenanceTasks.destroy']
    }
    safetyEquipment: {
      show: typeof routes['boats.safetyEquipment.show']
      photos: {
        store: typeof routes['boats.safetyEquipment.photos.store']
        destroy: typeof routes['boats.safetyEquipment.photos.destroy']
      }
    }
    genericEquipment: {
      show: typeof routes['boats.genericEquipment.show']
      photos: {
        store: typeof routes['boats.genericEquipment.photos.store']
        destroy: typeof routes['boats.genericEquipment.photos.destroy']
      }
    }
    maintenanceSheets: {
      store: typeof routes['boats.maintenanceSheets.store']
      complete: typeof routes['boats.maintenanceSheets.complete']
      destroy: typeof routes['boats.maintenanceSheets.destroy']
    }
    maintenanceSheetItems: {
      update: typeof routes['boats.maintenanceSheetItems.update']
    }
    incidents: {
      store: typeof routes['boats.incidents.store']
      update: typeof routes['boats.incidents.update']
      destroy: typeof routes['boats.incidents.destroy']
      show: typeof routes['boats.incidents.show']
      photos: {
        store: typeof routes['boats.incidents.photos.store']
        destroy: typeof routes['boats.incidents.photos.destroy']
      }
    }
    equipmentActions: {
      store: typeof routes['boats.equipmentActions.store']
      update: typeof routes['boats.equipmentActions.update']
      destroy: typeof routes['boats.equipmentActions.destroy']
    }
    simulator: typeof routes['boats.simulator']
    fuelLogs: {
      store: typeof routes['boats.fuelLogs.store']
      destroy: typeof routes['boats.fuelLogs.destroy']
    }
    navigationLogs: {
      store: typeof routes['boats.navigationLogs.store']
      update: typeof routes['boats.navigationLogs.update']
      close: typeof routes['boats.navigationLogs.close']
      destroy: typeof routes['boats.navigationLogs.destroy']
      crew: {
        sync: typeof routes['boats.navigationLogs.crew.sync']
      }
      crewRole: {
        download: typeof routes['boats.navigationLogs.crewRole.download']
      }
      show: typeof routes['boats.navigationLogs.show']
      entries: {
        store: typeof routes['boats.navigationLogs.entries.store']
        update: typeof routes['boats.navigationLogs.entries.update']
        destroy: typeof routes['boats.navigationLogs.entries.destroy']
      }
    }
    adminDocuments: {
      store: typeof routes['boats.adminDocuments.store']
      update: typeof routes['boats.adminDocuments.update']
      destroy: typeof routes['boats.adminDocuments.destroy']
    }
    position: {
      store: typeof routes['boats.position.store']
    }
    reservations: {
      index: typeof routes['boats.reservations.index']
      store: typeof routes['boats.reservations.store']
      update: typeof routes['boats.reservations.update']
      destroy: typeof routes['boats.reservations.destroy']
      payment: {
        update: typeof routes['boats.reservations.payment.update']
      }
      securityDeposit: {
        update: typeof routes['boats.reservations.securityDeposit.update']
      }
      inspection: {
        show: typeof routes['boats.reservations.inspection.show']
      }
      inspections: {
        store: typeof routes['boats.reservations.inspections.store']
        update: typeof routes['boats.reservations.inspections.update']
        destroy: typeof routes['boats.reservations.inspections.destroy']
        items: {
          set: typeof routes['boats.reservations.inspections.items.set']
          destroy: typeof routes['boats.reservations.inspections.items.destroy']
        }
        equipmentActions: {
          store: typeof routes['boats.reservations.inspections.equipmentActions.store']
          destroy: typeof routes['boats.reservations.inspections.equipmentActions.destroy']
        }
        pdf: typeof routes['boats.reservations.inspections.pdf']
        sign: typeof routes['boats.reservations.inspections.sign']
        send: typeof routes['boats.reservations.inspections.send']
        photos: {
          store: typeof routes['boats.reservations.inspections.photos.store']
          destroy: typeof routes['boats.reservations.inspections.photos.destroy']
        }
      }
      crew: {
        show: typeof routes['boats.reservations.crew.show']
        store: typeof routes['boats.reservations.crew.store']
        destroy: typeof routes['boats.reservations.crew.destroy']
        pdf: typeof routes['boats.reservations.crew.pdf']
      }
      contract: {
        show: typeof routes['boats.reservations.contract.show']
        store: typeof routes['boats.reservations.contract.store']
        pdf: typeof routes['boats.reservations.contract.pdf']
        signedDocument: typeof routes['boats.reservations.contract.signedDocument']
        send: typeof routes['boats.reservations.contract.send']
        sign: typeof routes['boats.reservations.contract.sign']
        destroy: typeof routes['boats.reservations.contract.destroy']
      }
    }
    publicBooking: {
      update: typeof routes['boats.publicBooking.update']
    }
    calendarFeed: {
      regenerate: typeof routes['boats.calendarFeed.regenerate']
      update: typeof routes['boats.calendarFeed.update']
      revoke: typeof routes['boats.calendarFeed.revoke']
    }
    externalCalendars: {
      store: typeof routes['boats.externalCalendars.store']
      sync: typeof routes['boats.externalCalendars.sync']
      destroy: typeof routes['boats.externalCalendars.destroy']
    }
    assign: typeof routes['boats.assign']
    instrumentSource: {
      upsert: typeof routes['boats.instrumentSource.upsert']
      destroy: typeof routes['boats.instrumentSource.destroy']
    }
    instrumentAlertRules: {
      store: typeof routes['boats.instrumentAlertRules.store']
      update: typeof routes['boats.instrumentAlertRules.update']
      destroy: typeof routes['boats.instrumentAlertRules.destroy']
    }
    instrumentIngestToken: {
      store: typeof routes['boats.instrumentIngestToken.store']
      destroy: typeof routes['boats.instrumentIngestToken.destroy']
    }
    instrumentPairing: {
      store: typeof routes['boats.instrumentPairing.store']
    }
    instrumentDevices: {
      updateTags: typeof routes['boats.instrumentDevices.updateTags']
    }
    telemetry: {
      store: typeof routes['boats.telemetry.store']
    }
  }
  boatEquipment: {
    storeEngine: typeof routes['boat_equipment.store_engine']
    editEngine: typeof routes['boat_equipment.edit_engine']
    updateEngine: typeof routes['boat_equipment.update_engine']
    updateEngineStatus: typeof routes['boat_equipment.update_engine_status']
    updateEngineNotes: typeof routes['boat_equipment.update_engine_notes']
    incrementEngineHours: typeof routes['boat_equipment.increment_engine_hours']
    updateEngineInstrumentKey: typeof routes['boat_equipment.update_engine_instrument_key']
    destroyEngine: typeof routes['boat_equipment.destroy_engine']
    storeSail: typeof routes['boat_equipment.store_sail']
    editSail: typeof routes['boat_equipment.edit_sail']
    updateSail: typeof routes['boat_equipment.update_sail']
    destroySail: typeof routes['boat_equipment.destroy_sail']
    editRig: typeof routes['boat_equipment.edit_rig']
    upsertRig: typeof routes['boat_equipment.upsert_rig']
    destroyRig: typeof routes['boat_equipment.destroy_rig']
  }
  boatMedia: {
    storeEngineDocument: typeof routes['boat_media.store_engine_document']
    destroyEngineMedia: typeof routes['boat_media.destroy_engine_media']
    downloadMedia: typeof routes['boat_media.download_media']
    downloadEngineMedia: typeof routes['boat_media.download_engine_media']
    storePhoto: typeof routes['boat_media.store_photo']
    storeDocument: typeof routes['boat_media.store_document']
    destroy: typeof routes['boat_media.destroy']
  }
  boatEngineParts: {
    store: typeof routes['boat_engine_parts.store']
    update: typeof routes['boat_engine_parts.update']
    destroy: typeof routes['boat_engine_parts.destroy']
    storeDocument: typeof routes['boat_engine_parts.store_document']
    destroyMedia: typeof routes['boat_engine_parts.destroy_media']
    downloadMedia: typeof routes['boat_engine_parts.download_media']
  }
  boatMaintenances: {
    store: typeof routes['boat_maintenances.store']
    destroy: typeof routes['boat_maintenances.destroy']
  }
  boatSafetyEquipment: {
    store: typeof routes['boat_safety_equipment.store']
    update: typeof routes['boat_safety_equipment.update']
    destroy: typeof routes['boat_safety_equipment.destroy']
  }
  boatGenericEquipment: {
    store: typeof routes['boat_generic_equipment.store']
    update: typeof routes['boat_generic_equipment.update']
    destroy: typeof routes['boat_generic_equipment.destroy']
  }
  engines: {
    index: typeof routes['engines.index']
  }
  owner: {
    boats: {
      index: typeof routes['owner.boats.index']
      show: typeof routes['owner.boats.show']
      requests: {
        store: typeof routes['owner.boats.requests.store']
      }
      tasks: {
        approve: typeof routes['owner.boats.tasks.approve']
        reject: typeof routes['owner.boats.tasks.reject']
      }
    }
  }
  ports: {
    index: typeof routes['ports.index']
    create: typeof routes['ports.create']
    store: typeof routes['ports.store']
    show: typeof routes['ports.show']
    edit: typeof routes['ports.edit']
    update: typeof routes['ports.update']
    destroy: typeof routes['ports.destroy']
    pontoons: {
      store: typeof routes['ports.pontoons.store']
      update: typeof routes['ports.pontoons.update']
      destroy: typeof routes['ports.pontoons.destroy']
      updatePosition: typeof routes['ports.pontoons.updatePosition']
      spots: {
        store: typeof routes['ports.pontoons.spots.store']
      }
    }
    mouillages: {
      store: typeof routes['ports.mouillages.store']
      update: typeof routes['ports.mouillages.update']
      destroy: typeof routes['ports.mouillages.destroy']
      updatePosition: typeof routes['ports.mouillages.updatePosition']
      spots: {
        store: typeof routes['ports.mouillages.spots.store']
      }
    }
    marinaStays: {
      store: typeof routes['ports.marinaStays.store']
      updateStatus: typeof routes['ports.marinaStays.updateStatus']
      invoice: typeof routes['ports.marinaStays.invoice']
      destroy: typeof routes['ports.marinaStays.destroy']
    }
    mooringContracts: {
      store: typeof routes['ports.mooringContracts.store']
      terminate: typeof routes['ports.mooringContracts.terminate']
      destroy: typeof routes['ports.mooringContracts.destroy']
    }
  }
  spots: {
    update: typeof routes['spots.update']
    destroy: typeof routes['spots.destroy']
  }
  newAccount: {
    create: typeof routes['new_account.create']
  }
  signup: {
    store: typeof routes['signup.store']
  }
  session: {
    create: typeof routes['session.create']
    destroy: typeof routes['session.destroy']
  }
  login: {
    store: typeof routes['login.store']
    twoFactor: {
      create: typeof routes['login.two_factor.create']
      store: typeof routes['login.two_factor.store']
    }
  }
  sso: {
    redirect: typeof routes['sso.redirect']
    callback: typeof routes['sso.callback']
  }
  password: {
    forgot: typeof routes['password.forgot']
    reset: typeof routes['password.reset']
  }
  passwordReset: {
    store: typeof routes['password_reset.store']
    update: typeof routes['password_reset.update']
  }
  emailVerification: {
    show: typeof routes['email_verification.show']
    resend: typeof routes['email_verification.resend']
    confirm: typeof routes['email_verification.confirm']
  }
  ai: {
    chat: typeof routes['ai.chat']
    fleetAnalysis: typeof routes['ai.fleetAnalysis']
    boatSuggestions: typeof routes['ai.boatSuggestions']
    engineSuggestions: typeof routes['ai.engineSuggestions']
    engineDiagnosis: typeof routes['ai.engineDiagnosis']
  }
  assistant: {
    start: typeof routes['assistant.start']
    message: typeof routes['assistant.message']
    action: {
      confirm: typeof routes['assistant.action.confirm']
      dismiss: typeof routes['assistant.action.dismiss']
    }
    archive: typeof routes['assistant.archive']
  }
  home: typeof routes['home']
  marketing: {
    en: {
      home: typeof routes['marketing.en.home']
      pricing: typeof routes['marketing.en.pricing']
      pricingLegacy: typeof routes['marketing.en.pricing_legacy']
      maintenance: typeof routes['marketing.en.maintenance']
      fleet: typeof routes['marketing.en.fleet']
      aiAssistant: typeof routes['marketing.en.aiAssistant']
      instruments: typeof routes['marketing.en.instruments']
      installSignalK: typeof routes['marketing.en.installSignalK']
      simulator: typeof routes['marketing.en.simulator']
      guide: typeof routes['marketing.en.guide']
      diagnosisAi: typeof routes['marketing.en.diagnosisAi']
      partsAi: typeof routes['marketing.en.partsAi']
      help: typeof routes['marketing.en.help']
      privacy: typeof routes['marketing.en.privacy']
      terms: typeof routes['marketing.en.terms']
      salesTerms: typeof routes['marketing.en.sales_terms']
      legalNotice: typeof routes['marketing.en.legal_notice']
      about: typeof routes['marketing.en.about']
      contact: typeof routes['marketing.en.contact']
    }
    fr: {
      home: typeof routes['marketing.fr.home']
      pricing: typeof routes['marketing.fr.pricing']
      maintenance: typeof routes['marketing.fr.maintenance']
      fleet: typeof routes['marketing.fr.fleet']
      aiAssistant: typeof routes['marketing.fr.aiAssistant']
      instruments: typeof routes['marketing.fr.instruments']
      installSignalK: typeof routes['marketing.fr.installSignalK']
      simulator: typeof routes['marketing.fr.simulator']
      guide: typeof routes['marketing.fr.guide']
      diagnosisAi: typeof routes['marketing.fr.diagnosisAi']
      partsAi: typeof routes['marketing.fr.partsAi']
      help: typeof routes['marketing.fr.help']
      privacy: typeof routes['marketing.fr.privacy']
      terms: typeof routes['marketing.fr.terms']
      salesTerms: typeof routes['marketing.fr.sales_terms']
      legalNotice: typeof routes['marketing.fr.legal_notice']
      about: typeof routes['marketing.fr.about']
      contact: typeof routes['marketing.fr.contact']
    }
    contact: typeof routes['marketing.contact'] & {
      store: typeof routes['marketing.contact.store']
    }
  }
  simulator: {
    session: typeof routes['simulator.session']
    createBoat: typeof routes['simulator.create_boat']
    addBoat: typeof routes['simulator.add_boat']
    lead: typeof routes['simulator.lead']
    emailSignup: typeof routes['simulator.email_signup']
    followUp: typeof routes['simulator.follow_up'] & {
      confirm: typeof routes['simulator.follow_up.confirm']
    }
    unsubscribe: typeof routes['simulator.unsubscribe'] & {
      confirm: typeof routes['simulator.unsubscribe.confirm']
    }
    share: {
      store: typeof routes['simulator.share.store']
      show: {
        fr: typeof routes['simulator.share.show.fr']
        en: typeof routes['simulator.share.show.en']
      }
    }
  }
  publicDiagnosis: {
    start: typeof routes['public_diagnosis.start']
    message: typeof routes['public_diagnosis.message']
  }
  publicPartSearch: {
    start: typeof routes['public_part_search.start']
    message: typeof routes['public_part_search.message']
  }
  planning: {
    index: typeof routes['planning.index']
  }
  locale: {
    set: typeof routes['locale.set']
  }
  theme: {
    set: typeof routes['theme.set']
  }
  settings: {
    index: typeof routes['settings.index']
    me: typeof routes['settings.me']
    twoFactor: {
      store: typeof routes['settings.two_factor.store']
      confirm: typeof routes['settings.two_factor.confirm']
      cancel: typeof routes['settings.two_factor.cancel']
      destroy: typeof routes['settings.two_factor.destroy']
      recoveryCodes: typeof routes['settings.two_factor.recovery_codes']
    }
    sessions: {
      destroyOthers: typeof routes['settings.sessions.destroy_others']
      destroyRemembered: typeof routes['settings.sessions.destroy_remembered']
      notifications: typeof routes['settings.sessions.notifications']
      destroy: typeof routes['settings.sessions.destroy']
    }
    account: {
      export: typeof routes['settings.account.export']
      leave: typeof routes['settings.account.leave']
      destroy: typeof routes['settings.account.destroy']
    }
    notifications: typeof routes['settings.notifications'] & {
      preferences: typeof routes['settings.notifications.preferences']
    }
    profile: {
      update: typeof routes['settings.profile.update']
    }
    password: {
      update: typeof routes['settings.password.update']
    }
    locale: {
      update: typeof routes['settings.locale.update']
    }
    theme: {
      update: typeof routes['settings.theme.update']
    }
    org: typeof routes['settings.org'] & {
      destroy: typeof routes['settings.org.destroy']
      restore: typeof routes['settings.org.restore']
      twoFactor: typeof routes['settings.org.two_factor']
      sso: typeof routes['settings.org.sso']
      update: typeof routes['settings.org.update']
    }
    members: typeof routes['settings.members']
    billing: typeof routes['settings.billing'] & {
      checkout: typeof routes['settings.billing.checkout']
      portal: typeof routes['settings.billing.portal']
      module: {
        add: typeof routes['settings.billing.module.add']
        remove: typeof routes['settings.billing.module.remove']
        enterprise: {
          activate: typeof routes['settings.billing.module.enterprise.activate']
          deactivate: typeof routes['settings.billing.module.enterprise.deactivate']
        }
      }
      addon: {
        set: typeof routes['settings.billing.addon.set']
      }
      onlinePayments: {
        connect: typeof routes['settings.billing.onlinePayments.connect']
        refresh: typeof routes['settings.billing.onlinePayments.refresh']
        return: typeof routes['settings.billing.onlinePayments.return']
        disconnect: typeof routes['settings.billing.onlinePayments.disconnect']
      }
      invoiceReminders: {
        update: typeof routes['settings.billing.invoiceReminders.update']
      }
      accounting: {
        update: typeof routes['settings.billing.accounting.update']
      }
    }
    ai: typeof routes['settings.ai'] & {
      update: typeof routes['settings.ai.update']
      provider: {
        update: typeof routes['settings.ai.provider.update']
      }
      apiKey: {
        update: typeof routes['settings.ai.apiKey.update']
        remove: typeof routes['settings.ai.apiKey.remove']
      }
    }
    auditLog: typeof routes['settings.auditLog']
    api: typeof routes['settings.api'] & {
      tokens: {
        store: typeof routes['settings.api.tokens.store']
        destroy: typeof routes['settings.api.tokens.destroy']
      }
    }
    branding: typeof routes['settings.branding'] & {
      update: typeof routes['settings.branding.update']
      logo: {
        upload: typeof routes['settings.branding.logo.upload']
        delete: typeof routes['settings.branding.logo.delete']
      }
    }
    exports: typeof routes['settings.exports']
    import: typeof routes['settings.import'] & {
      guide: typeof routes['settings.import.guide']
      preview: typeof routes['settings.import.preview']
      confirm: typeof routes['settings.import.confirm']
      cancel: typeof routes['settings.import.cancel']
      template: typeof routes['settings.import.template']
    }
    tags: typeof routes['settings.tags'] & {
      store: typeof routes['settings.tags.store']
      update: typeof routes['settings.tags.update']
      destroy: typeof routes['settings.tags.destroy']
    }
  }
  exports: {
    download: typeof routes['exports.download']
  }
  maintenance: {
    history: typeof routes['maintenance.history'] & {
      pdf: typeof routes['maintenance.history.pdf']
      csv: typeof routes['maintenance.history.csv']
    }
  }
  diagnostic: {
    index: typeof routes['diagnostic.index']
    firstContact: typeof routes['diagnostic.firstContact']
    checklist: typeof routes['diagnostic.checklist']
    sheet: typeof routes['diagnostic.sheet']
    steps: {
      toggle: typeof routes['diagnostic.steps.toggle']
    }
    reset: typeof routes['diagnostic.reset']
  }
  spareParts: {
    index: typeof routes['spareParts.index']
    identify: typeof routes['spareParts.identify']
    assembly: typeof routes['spareParts.assembly']
    chat: {
      show: typeof routes['spareParts.chat.show']
      start: typeof routes['spareParts.chat.start']
      message: typeof routes['spareParts.chat.message']
    }
    cart: {
      add: typeof routes['spareParts.cart.add']
      update: typeof routes['spareParts.cart.update']
      remove: typeof routes['spareParts.cart.remove']
      export: typeof routes['spareParts.cart.export']
    }
  }
  organization: {
    members: {
      index: typeof routes['organization.members.index']
      update: typeof routes['organization.members.update']
      destroy: typeof routes['organization.members.destroy']
    }
    invitations: {
      store: typeof routes['organization.invitations.store']
      destroy: typeof routes['organization.invitations.destroy']
    }
  }
  invitations: {
    show: typeof routes['invitations.show']
    accept: typeof routes['invitations.accept']
    register: typeof routes['invitations.register']
    decline: typeof routes['invitations.decline']
  }
  webhooks: {
    stripe: typeof routes['webhooks.stripe'] & {
      connect: typeof routes['webhooks.stripe.connect']
    }
  }
  mailPreviews: {
    index: typeof routes['mail_previews.index']
    show: typeof routes['mail_previews.show']
  }
  pdfPreviews: {
    index: typeof routes['pdf_previews.index']
    show: typeof routes['pdf_previews.show']
  }
  signalkProbe: {
    show: typeof routes['signalk_probe.show']
  }
  demo: {
    login: typeof routes['demo.login']
  }
  notifications: {
    index: typeof routes['notifications.index']
    markAllAsRead: typeof routes['notifications.markAllAsRead']
    markAsRead: typeof routes['notifications.markAsRead']
    destroy: typeof routes['notifications.destroy']
    unsubscribe: typeof routes['notifications.unsubscribe'] & {
      confirm: typeof routes['notifications.unsubscribe.confirm']
    }
  }
  emails: {
    lifecycle: {
      unsubscribe: typeof routes['emails.lifecycle.unsubscribe'] & {
        confirm: typeof routes['emails.lifecycle.unsubscribe.confirm']
      }
    }
  }
  crew: {
    index: typeof routes['crew.index']
    store: typeof routes['crew.store']
    show: typeof routes['crew.show']
    update: typeof routes['crew.update']
    destroy: typeof routes['crew.destroy']
    certifications: {
      store: typeof routes['crew.certifications.store']
      destroy: typeof routes['crew.certifications.destroy']
    }
    planning: {
      index: typeof routes['crew.planning.index']
    }
    unavailabilities: {
      store: typeof routes['crew.unavailabilities.store']
      destroy: typeof routes['crew.unavailabilities.destroy']
    }
  }
  navigation: {
    logbook: typeof routes['navigation.logbook']
    fuel: typeof routes['navigation.fuel']
    incidents: typeof routes['navigation.incidents']
  }
  calendar: {
    feed: typeof routes['calendar.feed']
  }
  book: {
    fleet: typeof routes['book.fleet']
    show: typeof routes['book.show']
    request: typeof routes['book.request']
  }
  reservations: {
    index: typeof routes['reservations.index']
    export: typeof routes['reservations.export']
    calendarFeed: {
      regenerate: typeof routes['reservations.calendarFeed.regenerate']
      update: typeof routes['reservations.calendarFeed.update']
      revoke: typeof routes['reservations.calendarFeed.revoke']
    }
  }
  clients: {
    index: typeof routes['clients.index']
    exportCsv: typeof routes['clients.exportCsv']
    show: typeof routes['clients.show']
    export: typeof routes['clients.export']
    documents: {
      store: typeof routes['clients.documents.store']
    }
    media: {
      destroy: typeof routes['clients.media.destroy']
      download: typeof routes['clients.media.download']
    }
    store: typeof routes['clients.store']
    update: typeof routes['clients.update']
    destroy: typeof routes['clients.destroy']
    anonymize: typeof routes['clients.anonymize']
  }
  pricingSeasons: {
    index: typeof routes['pricingSeasons.index']
    store: typeof routes['pricingSeasons.store']
    update: typeof routes['pricingSeasons.update']
    destroy: typeof routes['pricingSeasons.destroy']
  }
  invoices: {
    index: typeof routes['invoices.index']
    export: typeof routes['invoices.export'] & {
      fec: typeof routes['invoices.export.fec']
    }
    show: typeof routes['invoices.show']
    pdf: typeof routes['invoices.pdf']
    create: typeof routes['invoices.create']
    store: typeof routes['invoices.store']
    fromReservation: typeof routes['invoices.fromReservation']
    edit: typeof routes['invoices.edit']
    send: typeof routes['invoices.send']
    convert: typeof routes['invoices.convert']
    pay: typeof routes['invoices.pay'] & {
      public: {
        show: typeof routes['invoices.pay.public.show']
        checkout: typeof routes['invoices.pay.public.checkout']
      }
    }
    markSent: typeof routes['invoices.markSent']
    paymentLink: typeof routes['invoices.paymentLink']
    creditNotes: {
      create: typeof routes['invoices.creditNotes.create']
      store: typeof routes['invoices.creditNotes.store']
    }
    reminders: {
      store: typeof routes['invoices.reminders.store']
      update: typeof routes['invoices.reminders.update']
    }
    payment: typeof routes['invoices.payment']
    update: typeof routes['invoices.update']
    destroy: typeof routes['invoices.destroy']
  }
  push: {
    subscriptions: {
      store: typeof routes['push.subscriptions.store']
      destroyByEndpoint: typeof routes['push.subscriptions.destroyByEndpoint']
      destroy: typeof routes['push.subscriptions.destroy']
    }
  }
  pwa: {
    manifest: typeof routes['pwa.manifest']
  }
  reports: {
    index: typeof routes['reports.index']
    export: typeof routes['reports.export']
    digest: {
      unsubscribe: typeof routes['reports.digest.unsubscribe'] & {
        confirm: typeof routes['reports.digest.unsubscribe.confirm']
      }
    }
  }
  inventory: {
    index: typeof routes['inventory.index']
    importEngineParts: typeof routes['inventory.importEngineParts']
    store: typeof routes['inventory.store']
    show: typeof routes['inventory.show']
    update: typeof routes['inventory.update']
    destroy: typeof routes['inventory.destroy']
    adjust: typeof routes['inventory.adjust']
  }
  purchaseOrders: {
    index: typeof routes['purchaseOrders.index']
    store: typeof routes['purchaseOrders.store']
    reorder: typeof routes['purchaseOrders.reorder']
    update: typeof routes['purchaseOrders.update']
    send: typeof routes['purchaseOrders.send']
    receive: typeof routes['purchaseOrders.receive']
    cancel: typeof routes['purchaseOrders.cancel']
    destroy: typeof routes['purchaseOrders.destroy']
  }
  suppliers: {
    store: typeof routes['suppliers.store']
    update: typeof routes['suppliers.update']
    destroy: typeof routes['suppliers.destroy']
  }
  install: {
    signalkPlugin: typeof routes['install.signalkPlugin']
  }
  admin: {
    dashboard: typeof routes['admin.dashboard']
    organizations: {
      index: typeof routes['admin.organizations.index']
      create: typeof routes['admin.organizations.create']
      store: typeof routes['admin.organizations.store']
      ownerInvitation: {
        store: typeof routes['admin.organizations.ownerInvitation.store']
      }
      show: typeof routes['admin.organizations.show']
      ownership: {
        transfer: typeof routes['admin.organizations.ownership.transfer']
      }
      aiQuotaOverride: {
        update: typeof routes['admin.organizations.aiQuotaOverride.update']
        destroy: typeof routes['admin.organizations.aiQuotaOverride.destroy']
      }
      subscription: {
        offer: typeof routes['admin.organizations.subscription.offer']
        plan: typeof routes['admin.organizations.subscription.plan']
        freePeriod: typeof routes['admin.organizations.subscription.freePeriod']
      }
      grantedModule: {
        update: typeof routes['admin.organizations.grantedModule.update']
      }
    }
    users: {
      index: typeof routes['admin.users.index']
      show: typeof routes['admin.users.show']
      revokeAccess: typeof routes['admin.users.revokeAccess']
      verificationEmail: typeof routes['admin.users.verificationEmail']
      passwordReset: typeof routes['admin.users.passwordReset']
      suspend: typeof routes['admin.users.suspend']
      unsuspend: typeof routes['admin.users.unsuspend']
      deletion: {
        store: typeof routes['admin.users.deletion.store']
        destroy: typeof routes['admin.users.deletion.destroy']
      }
    }
    impersonation: {
      store: typeof routes['admin.impersonation.store']
      destroy: typeof routes['admin.impersonation.destroy']
    }
    contactMessages: {
      index: typeof routes['admin.contactMessages.index']
      show: typeof routes['admin.contactMessages.show']
      status: {
        update: typeof routes['admin.contactMessages.status.update']
      }
    }
    simulatorLeads: {
      index: typeof routes['admin.simulatorLeads.index']
      export: typeof routes['admin.simulatorLeads.export']
    }
    catalogs: {
      index: typeof routes['admin.catalogs.index']
      create: typeof routes['admin.catalogs.create']
      store: typeof routes['admin.catalogs.store']
      edit: typeof routes['admin.catalogs.edit']
      update: typeof routes['admin.catalogs.update']
    }
    announcements: {
      index: typeof routes['admin.announcements.index']
      create: typeof routes['admin.announcements.create']
      store: typeof routes['admin.announcements.store']
      edit: typeof routes['admin.announcements.edit']
      update: typeof routes['admin.announcements.update']
      destroy: typeof routes['admin.announcements.destroy']
    }
    aiUsage: {
      index: typeof routes['admin.aiUsage.index']
    }
    jobs: {
      index: typeof routes['admin.jobs.index']
    }
    dataTransfers: {
      index: typeof routes['admin.dataTransfers.index']
      imports: {
        retry: typeof routes['admin.dataTransfers.imports.retry']
      }
      exports: {
        retry: typeof routes['admin.dataTransfers.exports.retry']
      }
    }
    subscriptions: {
      index: typeof routes['admin.subscriptions.index']
    }
    actions: {
      index: typeof routes['admin.actions.index']
    }
    featureFlags: {
      index: typeof routes['admin.featureFlags.index']
      show: typeof routes['admin.featureFlags.show']
      update: typeof routes['admin.featureFlags.update']
      overrides: {
        store: typeof routes['admin.featureFlags.overrides.store']
        destroy: typeof routes['admin.featureFlags.overrides.destroy']
      }
    }
  }
  api: {
    instruments: {
      ingest: typeof routes['api.instruments.ingest']
      inventory: typeof routes['api.instruments.inventory']
      pairing: {
        store: typeof routes['api.instruments.pairing.store']
        poll: typeof routes['api.instruments.pairing.poll']
      }
    }
    v1: {
      boats: {
        index: typeof routes['api.v1.boats.index']
        show: typeof routes['api.v1.boats.show']
        maintenanceTasks: typeof routes['api.v1.boats.maintenance_tasks']
      }
      reservations: {
        index: typeof routes['api.v1.reservations.index']
      }
      invoices: {
        index: typeof routes['api.v1.invoices.index']
      }
      clients: {
        index: typeof routes['api.v1.clients.index']
      }
    }
  }
}
