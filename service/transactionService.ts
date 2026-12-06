import { db } from "~/lib/firebase.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import type { RecurrenceFrequency, Transaction } from "~/constants/transactions.js";
import { calculateNextOccurrenceDate } from "~/lib/recurrence.js";
import { removeUndefined } from "~/lib/utils.js";

export interface TransactionInput {
  name: string;
  amount: number;
  type: string;
  category: string;
  paymentMethod: string;
  date: Date;
  tags?: string[];
  isRecurring?: boolean;
  recurrenceFrequency?: RecurrenceFrequency;
  nextOccurrenceDate?: Date;
  isBill?: boolean;
  dueDate?: Date;
  isPaid?: boolean;
  accountId?: string;
}

/** Firestore allows at most 500 writes per batch. */
export const FIRESTORE_BATCH_LIMIT = 500;

/**
 * Saves many transactions using atomic batches of up to 500. Returns how many were
 * saved before a failure so callers can report partial imports honestly.
 */
export const addTransactionsBatch = async (
  userId: string,
  transactions: TransactionInput[]
): Promise<{ saved: number; failed: boolean }> => {
  let saved = 0;

  for (let index = 0; index < transactions.length; index += FIRESTORE_BATCH_LIMIT) {
    const chunk = transactions.slice(index, index + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(db());
    const now = Timestamp.now();

    for (const data of chunk) {
      const ref = doc(collection(db(), "users", userId, "transactions"));
      batch.set(ref, {
        ...removeUndefined(data),
        date: Timestamp.fromDate(data.date),
        createdAt: now,
        updatedAt: now,
      });
    }

    try {
      await batch.commit();
      saved += chunk.length;
    } catch (error) {
      console.error("Erro ao salvar lote de transações:", error);
      return { saved, failed: true };
    }
  }

  return { saved, failed: false };
};

/**
 * Adiciona uma nova transação ao Firestore
 */
export const addTransaction = async (
  userId: string,
  transactionData: TransactionInput
): Promise<string> => {
  try {
    const transactionToSave = {
      ...transactionData,
      date: Timestamp.fromDate(transactionData.date),
      ...(transactionData.nextOccurrenceDate && {
        nextOccurrenceDate: Timestamp.fromDate(transactionData.nextOccurrenceDate),
      }),
      ...(transactionData.dueDate && {
        dueDate: Timestamp.fromDate(transactionData.dueDate),
      }),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const docRef = await addDoc(
      collection(db(), "users", userId, "transactions"),
      transactionToSave
    );

    return docRef.id;
  } catch (error) {
    console.error("Erro ao adicionar transação:", error);
    throw new Error("Erro ao salvar transação no Firebase");
  }
};

/**
 * Atualiza uma transação existente no Firestore
 */
export const updateTransaction = async (
  userId: string,
  transactionId: string,
  transactionData: Partial<TransactionInput>
): Promise<void> => {
  try {
    const updateData: {
      [key: string]: string | number | boolean | Date | Timestamp | string[] | undefined;
    } = {
      ...transactionData,
      updatedAt: Timestamp.now(),
    };

    // Converter data para Timestamp se fornecida
    if (transactionData.date) {
      updateData.date = Timestamp.fromDate(transactionData.date);
    }

    if (transactionData.nextOccurrenceDate) {
      updateData.nextOccurrenceDate = Timestamp.fromDate(
        transactionData.nextOccurrenceDate
      );
    }

    if (transactionData.dueDate) {
      updateData.dueDate = Timestamp.fromDate(transactionData.dueDate);
    }

    const transactionRef = doc(
      db(),
      "users",
      userId,
      "transactions",
      transactionId
    );
    
    await updateDoc(transactionRef, updateData);
  } catch (error) {
    console.error("Erro ao atualizar transação:", error);
    throw new Error("Erro ao atualizar transação no Firebase");
  }
};

/**
 * Remove uma transação do Firestore
 */
export const deleteTransaction = async (
  userId: string,
  transactionId: string
): Promise<void> => {
  try {
    const transactionRef = doc(
      db(),
      "users",
      userId,
      "transactions",
      transactionId
    );
    
    await deleteDoc(transactionRef);
  } catch (error) {
    console.error("Erro ao remover transação:", error);
    throw new Error("Erro ao remover transação do Firebase");
  }
};

/**
 * Busca transações do usuário em um intervalo de datas
 */
export const getTransactions = async (
  userId: string,
  startDate?: Date,
  endDate?: Date
): Promise<Transaction[]> => {
  try {
    let transactionsQuery = query(
      collection(db(), "users", userId, "transactions"),
      orderBy("date", "desc")
    );

    // Adicionar filtros de data se fornecidos
    if (startDate && endDate) {
      const endDateAdjusted = new Date(endDate);
      endDateAdjusted.setDate(endDateAdjusted.getDate() + 1); // Incluir o último dia

      transactionsQuery = query(
        collection(db(), "users", userId, "transactions"),
        where("date", ">=", Timestamp.fromDate(startDate)),
        where("date", "<", Timestamp.fromDate(endDateAdjusted)),
        orderBy("date", "desc")
      );
    }

    const querySnapshot = await getDocs(transactionsQuery);

    const transactions: Transaction[] = querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        date: data.date?.toDate() || new Date(),
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        ...(data.nextOccurrenceDate && {
          nextOccurrenceDate: data.nextOccurrenceDate.toDate(),
        }),
        ...(data.dueDate && {
          dueDate: data.dueDate.toDate(),
        }),
      } as Transaction;
    });

    return transactions;
  } catch (error) {
    console.error("Erro ao buscar transações:", error);
    throw new Error("Erro ao buscar transações do Firebase");
  }
};

/**
 * Busca as transações recorrentes do usuário (independente do período
 * selecionado no dashboard), para verificar quais ocorrências estão vencidas.
 */
export const getRecurringTransactions = async (
  userId: string
): Promise<Transaction[]> => {
  try {
    const recurringQuery = query(
      collection(db(), "users", userId, "transactions"),
      where("isRecurring", "==", true)
    );

    const querySnapshot = await getDocs(recurringQuery);

    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        date: data.date?.toDate() || new Date(),
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        ...(data.nextOccurrenceDate && {
          nextOccurrenceDate: data.nextOccurrenceDate.toDate(),
        }),
      } as Transaction;
    });
  } catch (error) {
    console.error("Erro ao buscar transações recorrentes:", error);
    throw new Error("Erro ao buscar transações recorrentes do Firebase");
  }
};

/**
 * Confirma a ocorrência vencida de uma transação recorrente: cria uma nova
 * transação (não recorrente) com os mesmos dados na data de vencimento e
 * avança a data da próxima ocorrência da transação recorrente original.
 */
export const confirmRecurringOccurrence = async (
  userId: string,
  recurringTransaction: Transaction
): Promise<string> => {
  if (
    !recurringTransaction.recurrenceFrequency ||
    !recurringTransaction.nextOccurrenceDate
  ) {
    throw new Error("Transação recorrente inválida");
  }

  const occurrenceDate = recurringTransaction.nextOccurrenceDate;

  const newTransactionId = await addTransaction(userId, {
    name: recurringTransaction.name,
    amount: recurringTransaction.amount,
    type: recurringTransaction.type,
    category: recurringTransaction.category,
    paymentMethod: recurringTransaction.paymentMethod,
    date: occurrenceDate,
    tags: recurringTransaction.tags,
  });

  const nextOccurrenceDate = calculateNextOccurrenceDate(
    occurrenceDate,
    recurringTransaction.recurrenceFrequency
  );

  await updateTransaction(userId, recurringTransaction.id, {
    nextOccurrenceDate,
  });

  return newTransactionId;
};

/**
 * Pula a ocorrência vencida de uma transação recorrente, sem criar uma nova
 * transação, apenas avançando a data da próxima ocorrência.
 */
export const skipRecurringOccurrence = async (
  userId: string,
  recurringTransaction: Transaction
): Promise<void> => {
  if (
    !recurringTransaction.recurrenceFrequency ||
    !recurringTransaction.nextOccurrenceDate
  ) {
    throw new Error("Transação recorrente inválida");
  }

  const nextOccurrenceDate = calculateNextOccurrenceDate(
    recurringTransaction.nextOccurrenceDate,
    recurringTransaction.recurrenceFrequency
  );

  await updateTransaction(userId, recurringTransaction.id, {
    nextOccurrenceDate,
  });
};

/**
 * Busca as contas a pagar do usuário (transações marcadas como `isBill`),
 * independente do período selecionado no dashboard, para verificar quais
 * estão próximas do vencimento ou já vencidas.
 */
export const getUpcomingBills = async (userId: string): Promise<Transaction[]> => {
  try {
    const billsQuery = query(
      collection(db(), "users", userId, "transactions"),
      where("isBill", "==", true)
    );

    const querySnapshot = await getDocs(billsQuery);

    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        date: data.date?.toDate() || new Date(),
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        ...(data.dueDate && { dueDate: data.dueDate.toDate() }),
      } as Transaction;
    });
  } catch (error) {
    console.error("Erro ao buscar contas a pagar:", error);
    throw new Error("Erro ao buscar contas a pagar do Firebase");
  }
};

/**
 * Marca uma conta a pagar como paga.
 */
export const markBillAsPaid = async (
  userId: string,
  transactionId: string
): Promise<void> => {
  await updateTransaction(userId, transactionId, { isPaid: true });
};